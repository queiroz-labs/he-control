// Camada de transporte do K767 (ver PROTOCOLO_K767.md, seção 2).
// Uma mensagem lógica de 64 bytes vai em 5 quadros (report 0x09, 19 bytes cada).
// Cada quadro de dados é confirmado (ACK) por quem recebe.
//
// Organização:
//  - Todo quadro de DADOS que chega é confirmado na hora e montado numa mensagem.
//  - Mensagem completa: se for a resposta esperada, vai para quem pediu; se for espontânea
//    (ex.: profundidade das teclas no Feedback visual), vai para `aoMensagemEspontanea`.
//  - Quadros soltos/repetidos (o teclado às vezes reenvia o último) são confirmados e descartados.

export const REPORT_ID = 0x09;
export const TAM_REPORT = 19;
export const TAM_MSG = 64;
const MAGICO = 0x66;
const TOTAL = 5;
const PEDACOS_PC = [14, 14, 14, 14, 8];

const soma = (u8, ini, fim) => { let s = 0; for (let i = ini; i < fim; i++) s += u8[i]; return s & 0xff; };

function cabecalho(seq, indice, tam) {
  return [MAGICO, ((seq >> 2) & 1) << 7 | TOTAL, ((seq >> 1) & 1) << 7 | indice, (seq & 1) << 7 | tam];
}

/** Divide uma mensagem de 64 bytes em 5 quadros, começando no contador `seq`. */
export function montarQuadros(msg, seq) {
  if (msg.length !== TAM_MSG) throw new Error('mensagem precisa ter 64 bytes');
  const quadros = []; let pos = 0;
  PEDACOS_PC.forEach((tam, i) => {
    const q = new Uint8Array(TAM_REPORT);
    q.set(cabecalho(seq, i + 1, tam), 0);
    q.set(msg.subarray(pos, pos + tam), 4);
    q[4 + tam] = soma(q, 0, 4 + tam);
    quadros.push(q); pos += tam; seq = (seq + 1) & 7;
  });
  return { quadros, proxSeq: seq };
}

/** ACK de um quadro recebido: mesmo cabeçalho com tamanho 0 + soma. */
export function montarAck(quadro) {
  const a = new Uint8Array(TAM_REPORT);
  a[0] = MAGICO; a[1] = quadro[1]; a[2] = quadro[2]; a[3] = quadro[3] & 0x80;
  a[4] = soma(a, 0, 4);
  return a;
}

/** Lê um quadro recebido. null se não for do protocolo ou se a soma estiver errada. */
export function lerQuadro(u8) {
  if (u8.length < 5 || u8[0] !== MAGICO) return null;
  const tam = u8[3] & 0x7f, indice = u8[2] & 0x7f, total = u8[1] & 0x7f;
  if (tam === 0) {
    if (u8[4] !== soma(u8, 0, 4)) return null;
    return { ack: true, indice, total, cab: u8.subarray(0, 4) };
  }
  if (4 + tam >= u8.length || u8[4 + tam] !== soma(u8, 0, 4 + tam)) return null;
  return { ack: false, indice, total, dados: u8.slice(4, 4 + tam), cab: u8.subarray(0, 4) };
}

/** Confere a soma final (byte 63) de uma mensagem lógica. */
export function mensagemValida(msg) {
  return msg.length === TAM_MSG && msg[63] === ((0xff - soma(msg, 0, 63)) & 0xff);
}

const atraso = (ms) => new Promise((r) => setTimeout(r, ms));

export class Transporte {
  // tempoAckMs: espera pela confirmação de CADA quadro. Medido em 57.738 confirmações (02/12): mediana 4 ms,
  // 99,9% até 20 ms, gravações até 31 ms. Com 250 ms, um quadro perdido no rádio custa ~0,25 s em vez de 1,5 s.
  constructor(dev, { tempoLimiteMs = 1500, tempoAckMs = 250, aoRegistrar = null, aoMensagemEspontanea = null } = {}) {
    this.dev = dev;
    this.seq = 1;                    // o site começa em 1 a cada sessão
    this.tempoLimiteMs = tempoLimiteMs;
    this.tempoAckMs = tempoAckMs;
    this.aoRegistrar = aoRegistrar;
    this.aoMensagemEspontanea = aoMensagemEspontanea;
    this.fila = Promise.resolve();   // uma troca por vez
    this.envios = Promise.resolve(); // um sendReport por vez
    this.esperaAck = null;           // { cab, ok }
    this.esperaResposta = null;      // { cmd, p1, ok }
    this.montagem = null;            // { proximo, partes }
    this.ouvinte = (ev) => this._receber(ev);
    dev.addEventListener('inputreport', this.ouvinte);
  }

  fechar() { this.dev.removeEventListener('inputreport', this.ouvinte); }
  _log(tipo, u8) { if (this.aoRegistrar) this.aoRegistrar(tipo, u8); }

  _enviarBruto(u8, tipo = 'ENVIO') {
    const p = this.envios.then(() => { this._log(tipo, u8); return this.dev.sendReport(REPORT_ID, u8); });
    this.envios = p.catch(() => {});
    return p;
  }

  /** Envia pacotes que não têm confirmação (Mural). Passa pela mesma fila de envios. */
  enviarSemConfirmacao(pacotes) {
    let ultimo = Promise.resolve();
    for (const p of pacotes) ultimo = this._enviarBruto(p, 'MURAL');
    return ultimo;
  }

  _receber(ev) {
    if (ev.reportId !== REPORT_ID) return;
    const u8 = new Uint8Array(ev.data.buffer, ev.data.byteOffset, ev.data.byteLength).slice();
    const q = lerQuadro(u8);
    if (!q) { this._log('RECEBIDO (inválido)', u8); return; }
    this._log('RECEBIDO', u8);
    if (q.ack) {
      const e = this.esperaAck;
      if (e && u8[1] === e.cab[1] && u8[2] === e.cab[2] && u8[3] === (e.cab[3] & 0x80)) { this.esperaAck = null; e.ok(); }
      return; // confirmações repetidas/antigas: ignorar
    }
    this._enviarBruto(montarAck(u8)).catch(() => {});   // todo quadro de dados é confirmado
    // montagem
    if (q.indice === 1) this.montagem = { proximo: 1, partes: [] };
    const m = this.montagem;
    if (!m || q.indice !== m.proximo) return;            // quadro solto/repetido: descartado
    m.partes.push(q.dados); m.proximo++;
    if (q.indice < TOTAL) return;
    this.montagem = null;
    const msg = new Uint8Array(TAM_MSG); msg[0] = REPORT_ID;
    let pos = 1; for (const p of m.partes) { msg.set(p.subarray(0, TAM_MSG - pos), pos); pos += p.length; }
    if (!mensagemValida(msg)) { this._log('MENSAGEM COM SOMA INVÁLIDA', msg); return; }
    this._entregar(msg);
  }

  _entregar(msg) {
    const e = this.esperaResposta;
    // Leitura por tecla: a tecla vem no início dos dados; no SOCD (92, tipo 04) vem depois do byte 02.
    const daTecla = (i) => msg[i] === e.chave[0] && msg[i + 1] === e.chave[1];
    // em página, a resposta tem que ser da MESMA página (uma resposta antiga de outra página não serve)
    if (e && msg[1] === e.cmd && msg[2] === e.p1 && (e.pag == null || msg[5] === e.pag) && (!e.chave || daTecla(7) || (msg[1] === 0x92 && msg[3] === 0x04 && (daTecla(8) || daTecla(10))))) {
      this.esperaResposta = null; e.ok(msg); return;
    }
    if (this.aoMensagemEspontanea && (msg[1] & 0x80)) { this.aoMensagemEspontanea(msg); return; }
    this._log('MENSAGEM DESCARTADA', msg);
  }

  _esperar(campo, dados) {
    return new Promise((ok, erro) => {
      const t = setTimeout(() => { if (this[campo] === obj) this[campo] = null; erro(new Error('O teclado não respondeu a tempo.')); }, this.tempoAckMs);
      const obj = { ...dados, ok: (v) => { clearTimeout(t); ok(v); } };
      this[campo] = obj;
    });
  }

  /**
   * Envia uma mensagem de 64 bytes e devolve a resposta do teclado (64 bytes).
   * `tentativas` > 1 só deve ser usado em LEITURAS (repetir uma leitura não muda nada).
   */
  trocar(msg, { tentativas = 1 } = {}) {
    const tarefa = this.fila.then(async () => {
      for (let t = 1; ; t++) {
        try { return await this._trocar(msg); } catch (e) {
          if (t >= tentativas) throw e;
          this._log(`REPETINDO (${e.message})`, new Uint8Array(0));
          await atraso(150);
        }
      }
    });
    this.fila = tarefa.catch(() => {});
    return tarefa;
  }

  /** Prepara a espera da resposta de `msg` (registrada antes de enviar: ela pode chegar muito rápido). */
  _prepararResposta(msg, aoReceber) {
    const leituraPorTecla = (msg[1] & 0x80) && msg[6] === 2;
    const obj = { cmd: msg[1], p1: msg[2], pag: msg[4] > 1 ? msg[5] : null, chave: leituraPorTecla ? [msg[7], msg[8]] : null, ok: aoReceber };
    this.esperaResposta = obj;
    return obj;
  }

  async _trocar(msg) {
    const leituraPorTecla = (msg[1] & 0x80) && msg[6] === 2;
    // A resposta é registrada antes de enviar (ela pode chegar logo após o último ACK).
    let recebida = null, avisar = null;
    const obj = { cmd: msg[1], p1: msg[2], pag: msg[4] > 1 ? msg[5] : null, chave: leituraPorTecla ? [msg[7], msg[8]] : null,
      ok: (v) => { recebida = v; if (avisar) avisar(v); } };
    this.esperaResposta = obj;
    try {
      const { quadros, proxSeq } = montarQuadros(msg, this.seq);
      this.seq = proxSeq;
      for (const q of quadros) {
        const ack = this._esperar('esperaAck', { cab: q.slice(0, 4) });
        await this._enviarBruto(q);
        await ack.catch((e) => { throw new Error(`${e.message} (confirmação do quadro ${q[2] & 0x7f})`); });
      }
      if (recebida) return recebida;
      return await new Promise((ok, erro) => {
        const t = setTimeout(() => erro(new Error('O teclado não respondeu a tempo.')), this.tempoLimiteMs);
        avisar = (v) => { clearTimeout(t); ok(v); };
      });
    } finally {
      if (this.esperaResposta === obj) this.esperaResposta = null;
    }
  }
}

/**
 * Transporte pelo CABO (372E:105B), como o site oficial faz no modo "Wired" (classe `ha`):
 * a mesma mensagem lógica, mas sem os quadros 0x66 e sem ACKs. Vai inteira num único
 * sendReport(0x09, msg[1..63]) e cada relatório recebido é a resposta inteira (63 bytes, sem o 0x09).
 * Ver capturas/01-ids-por-conexao.md.
 *
 * Fila presa (visto em 01/12, depois de reiniciar o PC): o teclado passou a entregar uma resposta ANTIGA
 * antes da nova, e às vezes a nova só saía no envio seguinte. Por isso:
 *  - numa gravação, só vale o eco idêntico ao enviado (eco antigo de outra tecla é ignorado);
 *  - sem resposta certa em ~100 ms, manda uma leitura de bateria (não muda nada) para "empurrar" a fila.
 */
const ESPERA_EMPURRAO_MS = 100;   // normal: a resposta chega em ~4 ms
const ESPERA_ATRASADO_MS = 8;     // depois de ver o atraso, empurra quase na hora
function leituraBateria() {
  const m = new Uint8Array(TAM_MSG); m[0] = REPORT_ID; m[1] = 0x87; m[4] = 1;
  m[63] = (0xff - soma(m, 0, 63)) & 0xff;
  return m;
}
const EMPURRAO = leituraBateria();

export class TransporteCabo extends Transporte {
  constructor(dev, opcoes = {}) {
    super(dev, { tempoLimiteMs: 1000, ...opcoes });   // o site espera 1 s pelo cabo
    this.pedido = null;
    this.atrasado = false;   // a última resposta só chegou depois do empurrão
  }

  /** Mural pelo cabo: mensagens lógicas de 64 bytes (08 01), enviadas sem esperar resposta, como o sendCommand do site. */
  enviarSemConfirmacao(mensagens) {
    let ultimo = Promise.resolve();
    for (const m of mensagens) {
      if (m.length !== TAM_MSG || !mensagemValida(m)) return Promise.reject(new Error('mensagem do mural inválida'));
      ultimo = this._enviarBruto(m.slice(1), 'MURAL');
    }
    return ultimo;
  }

  _receber(ev) {
    if (ev.reportId !== REPORT_ID) return;
    const dados = new Uint8Array(ev.data.buffer, ev.data.byteOffset, ev.data.byteLength);
    const msg = new Uint8Array(TAM_MSG); msg[0] = REPORT_ID;
    msg.set(dados.subarray(0, TAM_MSG - 1), 1);
    this._log('RECEBIDO', msg);
    if (!mensagemValida(msg)) { this._log('MENSAGEM COM SOMA INVÁLIDA', msg); return; }
    // Gravação esperando confirmação: o mesmo comando com outros bytes é eco antigo (outra tecla/valor).
    const p = this.pedido;
    if (p && this.esperaResposta && !(p[1] & 0x80) && msg[1] === p[1] && msg[2] === p[2] && !msg.every((b, i) => b === p[i])) {
      this._log('RESPOSTA ANTIGA (ignorada)', new Uint8Array(0)); return;
    }
    // Uma resposta igual ao pedido é válida: ex. 92 (teclas avançadas) com a lista vazia (visto no teclado em 01/12).
    this._entregar(msg);
  }

  async _trocar(msg) {
    if (msg.length !== TAM_MSG || !mensagemValida(msg)) throw new Error('mensagem inválida');
    let recebida = null, avisar = null;
    const obj = this._prepararResposta(msg, (v) => { recebida = v; if (avisar) avisar(v); });
    const chegou = (ms) => new Promise((ok) => {
      if (recebida) return ok(true);
      const t = setTimeout(() => { avisar = null; ok(false); }, ms);
      avisar = () => { clearTimeout(t); ok(true); };
    });
    try {
      this.pedido = msg;
      await this._enviarBruto(msg.slice(1));   // 63 bytes: o 0x09 vira o número do relatório
      const fim = performance.now() + this.tempoLimiteMs;
      let empurroes = 0;
      while (!(await chegou(Math.max(0, Math.min(this.atrasado ? ESPERA_ATRASADO_MS : ESPERA_EMPURRAO_MS, fim - performance.now()))))) {
        if (performance.now() >= fim) throw new Error('O teclado não respondeu a tempo.');
        await this._enviarBruto(EMPURRAO.slice(1), 'EMPURRÃO'); empurroes++;
      }
      this.atrasado = empurroes > 0;
      return recebida;
    } finally {
      this.pedido = null;
      if (this.esperaResposta === obj) this.esperaResposta = null;
    }
  }
}
