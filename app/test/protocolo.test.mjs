// Confere, byte a byte, que o app gera exatamente o que o site oficial enviou nas capturas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { montarQuadros, montarAck, lerQuadro, mensagemValida, Transporte } from '../src/protocolo/transporte.mjs';
import * as K from '../src/protocolo/k767.mjs';
import { TECLAS } from '../src/teclado/teclas.mjs';
const TECLAS_IDX = TECLAS.map((t) => t.k);

const CAPT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'capturas');
const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join(' ');
const bytes = (s) => Uint8Array.from(s.trim().split(/\s+/), (h) => parseInt(h, 16));

function carregar(nome) {
  return JSON.parse(readFileSync(join(CAPT, nome), 'utf8')).filter((e) => e.reportId === '0x09' && e.bytes);
}

/** Reconstrói as mensagens lógicas enviadas pelo PC numa captura, com o seq do 1º quadro. */
function mensagensDoPC(log) {
  const out = []; let buf = []; let seq0 = null; let quadrosBrutos = [];
  for (const e of log) {
    if (!e.tipo.startsWith('ENVIO')) continue;
    const u8 = bytes(e.bytes); const q = lerQuadro(u8);
    if (!q || q.ack) continue;
    if (q.indice === 1) { buf = []; quadrosBrutos = []; seq0 = (u8[1] >> 7) << 2 | (u8[2] >> 7) << 1 | (u8[3] >> 7); }
    if (q.indice !== 1 && quadrosBrutos.at(-1) === hex(u8)) continue;   // quadro reenviado pelo site
    buf.push(...q.dados); quadrosBrutos.push(hex(u8));
    if (q.indice === 5) out.push({ msg: Uint8Array.from(buf), seq0, quadros: quadrosBrutos });
  }
  return out;
}

const primeira = (arq) => mensagensDoPC(carregar(arq))[0];

test('todas as mensagens capturadas têm soma válida e os quadros saem idênticos', () => {
  let n = 0;
  for (const arq of readdirSync(CAPT).filter((f) => f.endsWith('.json') && f.startsWith('captura-'))) {
    for (const m of mensagensDoPC(carregar(arq))) {
      if (m.msg.length !== 64) continue; // a 1ª da leitura inicial foi capturada pela metade
      assert.ok(mensagemValida(m.msg), `${arq}: soma`);
      const { quadros } = montarQuadros(m.msg, m.seq0);
      assert.deepEqual(quadros.map(hex), m.quadros, `${arq}: quadros`);
      n++;
    }
  }
  assert.ok(n > 150, `poucas mensagens verificadas (${n})`);
});

const casos = [
  ['captura-10-rgb-brilho-12-para-13.json', () => K.gravarLuz({ efeito: 0x0f, modoCor: 7, r: 255, g: 0, b: 0, brilho: 13, velocidade: 1 })],
  ['captura-12-rgb-velocidade-1-para-2.json', () => K.gravarLuz({ efeito: 0x0f, modoCor: 7, r: 255, g: 0, b: 0, brilho: 12, velocidade: 2 })],
  ['captura-15-rgb-efeito-windmill-para-steady.json', () => K.gravarEfeito(0x01)],
  ['captura-16-rgb-random-color-desligar.json', () => K.gravarLuz({ efeito: 0x01, modoCor: 0, r: 255, g: 0, b: 0, brilho: 12, velocidade: 1 })],
  ['captura-17-rgb-cor-vermelho-para-azul.json', () => K.gravarLuz({ efeito: 0x01, modoCor: 0, r: 0, g: 0, b: 255, brilho: 12, velocidade: 1 })],
  ['captura-19-rgb-efeito-steady-para-windmill.json', () => K.gravarEfeito(0x0f)],
  ['captura-21-atuacao-W-1.000-para-0.995.json', () => K.gravarAtuacao(0x1e, K.mmParaPassos(0.995))],
  ['captura-25-atuacao-A-0.995-para-1.000.json', () => K.gravarAtuacao(0x2b, K.mmParaPassos(1.0))],
  ['captura-30-rapid-trigger-A-ligar.json', () => K.gravarRapid(0x2b, true, 1, 1)],
  ['captura-34-rapid-trigger-A-soltar-0.010-para-0.015.json', () => K.gravarRapid(0x2b, true, 3, 3)],
  ['captura-38-rapid-trigger-A-desligar.json', () => K.gravarRapid(0x2b, false, 1, 1)],
  ['captura-41-remap-Caps-para-LCtrl.json', () => K.gravarTecla(0, 0x2a, [0, 1, 0, 0])],
  ['captura-43-remap-Caps-restaurar-arrastando.json', () => K.gravarTecla(0, 0x2a, [0, 0, 0, 0x39])],
  ['captura-51-socd-A-D-last-input-salvar.json', () => K.gravarSocd(0x2b, 0x2d, 0x01)],
  ['captura-52-socd-A-D-apagar.json', () => K.apagarAvancada(0x2b)],
  ['captura-62-dks-G-apagar.json', () => K.apagarAvancada(0x2f)],
  ['captura-71-macro-teste-AB-salvar.json', () => K.gravarMacro('teste', [
    { uso: 4, atrasoMs: 1 }, { uso: 4, atrasoMs: 1, soltar: true }, { uso: 5, atrasoMs: 1 }, { uso: 5, atrasoMs: 1, soltar: true }])],
  ['captura-73-macro-teste-vincular-Fn-G-1vez.json', () => K.gravarTecla(1, 0x2f, [3, 1, 1, 0])],
  ['captura-75-remap-Fn-G-restaurar.json', () => K.gravarTecla(1, 0x2f, [0, 0, 0, 0x0a])],
  ['captura-76-macro-teste-apagar.json', () => K.apagarMacros()],
];
for (const [arq, fazer] of casos) {
  test(`gravação igual ao site: ${arq}`, () => assert.equal(hex(fazer().msg), hex(primeira(arq).msg)));
}

test('leituras iguais ao site', () => {
  const todas = readdirSync(CAPT).filter((f) => f.startsWith('captura-')).flatMap((f) => mensagensDoPC(carregar(f)).map((m) => hex(m.msg)));
  for (const c of [K.lerBateria(), K.lerLuz(), K.lerAtuacao(0x1e), K.lerRapid(0x2b), K.lerTecla(0, 0x2a), K.lerTecla(1, 0x2f), K.lerAvancadas()]) {
    assert.ok(todas.includes(hex(c.msg)), `${c.tipo} nunca foi enviado pelo site`);
  }
});

test('Feedback visual: comandos iguais ao site e leitura da profundidade', () => {
  const log = carregar('captura-9x-feedback-visual-W-3x-A-metade.json');
  const pc = mensagensDoPC(log).map((m) => hex(m.msg));
  assert.ok(pc.includes(hex(K.monitorManter().msg)), 'manter');
  assert.ok(pc.includes(hex(K.monitorParar().msg)), 'parar');
  const r = new Uint8Array(64); r.set(bytes('09 98 01 00 01 00 06 00 1e 02 c6 84 48'));
  assert.deepEqual(K.interpretar.profundidade(r), { tecla: 0x1e, passos: 710, acionada: true, sensor: 0x0448 });
  assert.ok(K.ehProfundidade(r));
});

test('Feedback visual: transporte separa mensagens espontâneas das respostas (captura real)', async () => {
  // Reproduz o trecho da captura com monitoramento: o "teclado" manda os quadros reais na ordem gravada.
  const log = carregar('captura-9x-feedback-visual-W-3x-A-metade.json').filter((e) => e.marca.startsWith('92'));
  const reais = log.map((e) => ({ pc: e.tipo.startsWith('ENVIO'), u8: bytes(e.bytes) }));
  const ouvintes = []; let pos = 0;
  const espontaneas = [];
  const dev = {
    addEventListener: (_, f) => ouvintes.push(f), removeEventListener() {},
    async sendReport() {},
  };
  const tr = new Transporte(dev, { aoMensagemEspontanea: (m) => espontaneas.push(K.interpretar.profundidade(m)) });
  // entrega todos os quadros do teclado; o transporte confirma e monta sozinho
  for (; pos < reais.length; pos++) if (!reais[pos].pc) ouvintes.forEach((f) => f({ reportId: 9, data: new DataView(reais[pos].u8.buffer) }));
  assert.ok(espontaneas.length > 500, `poucas mensagens de profundidade (${espontaneas.length})`);
  const maxW = Math.max(...espontaneas.filter((p) => p.tecla === 0x1e).map((p) => p.passos));
  assert.equal(K.passosParaMm(maxW), 3.55);
  tr.fechar();
});

test('todos os 20 efeitos e as funções básicas iguais ao site (captura-A)', () => {
  const log = carregar('captura-A-rgb-mural-funcoes-basicas.json');
  const pc = new Set(mensagensDoPC(log).map((m) => hex(m.msg)));
  for (const ef of Object.keys(K.EFEITOS).map(Number)) assert.ok(pc.has(hex(K.gravarEfeito(ef).msg)), `efeito ${ef}`);
  for (const f of ['modoMac', 'bloqueioWin', 'calibAdaptativa', 'otimCombo', 'baixoConsumo']) {
    assert.ok(pc.has(hex(K.gravarFuncao(f, 1).msg)), `${f}=1`);
    assert.ok(pc.has(hex(K.gravarFuncao(f, 0).msg)), `${f}=0`);
    assert.ok(pc.has(hex(K.lerFuncao(f).msg)), `ler ${f}`);
  }
  assert.ok(pc.has(hex(K.lerFuncao('hibernacao').msg)));
  // a gravação de hibernação = 0 aparece repetida nos quadros (teclado dormindo); o formato 16 bits foi visto com 00 01
  const cru = mensagem16 => hex(mensagem16).split(' ').slice(0, 9).join(' ');
  assert.equal(cru(K.gravarFuncao('hibernacao', 0).msg), '09 04 13 00 01 00 02 00 00');
  assert.throws(() => K.gravarFuncao('hibernacao', 1));            // proteção: 1 s faz o teclado dormir
  const r = new Uint8Array(64); r.set(bytes('09 84 13 00 01 00 02 00 b4'));
  assert.equal(K.interpretarFuncao('hibernacao', r), 180);
});

test('Mural: pacotes idênticos aos 141 quadros transmitidos pelo site e ao quadro de saída', () => {
  const log = JSON.parse(readFileSync(join(CAPT, 'captura-A-rgb-mural-funcoes-basicas.json'), 'utf8'));
  const env = (m) => log.filter((e) => e.marca.startsWith(m) && e.reportId === '0x09' && e.tipo.startsWith('ENVIO')).map((e) => bytes(e.bytes)).filter((b) => b[0] === 0x08);
  const quadros = []; let atual = null;
  for (const b of env('B0')) { if (b[2] === 0) { atual = []; quadros.push(atual); } atual.push(b); }
  assert.equal(quadros.length, 141);
  for (const q of quadros) {
    // extrai os grupos do quadro do site e reconstrói com o app
    const dados = q.flatMap((p) => Array.from(p.subarray(4, 4 + (p[3] - 16))));
    const grupos = []; let i = 0;
    while (i < dados.length) { const n = dados[i + 3]; grupos.push({ cor: dados.slice(i, i + 3), teclas: dados.slice(i + 4, i + 4 + n) }); i += 4 + n; }
    assert.equal(grupos.reduce((s, g) => s + g.teclas.length, 0), 81);
    assert.deepEqual(K.pacotesMural(grupos).map(hex), q.map(hex));
  }
  // saída do mural: todas as teclas pretas, em ordem crescente
  const saida = env('B1');
  const todas = Object.fromEntries(TECLAS_IDX.map((k) => [k, [0, 0, 0]]));
  assert.deepEqual(K.pacotesMural(K.gruposPorCor(todas)).map(hex), saida.map(hex));
});

test('lista de permitidos bloqueia o que não foi capturado', () => {
  assert.throws(() => K.gravarEfeito(0x14));
  assert.throws(() => K.gravarTecla(0, 0x2a, [0xff, 0xff, 0xff, 0xff]));
  assert.throws(() => K.gravarAtuacao(0x1e, 5));
  assert.throws(() => K.gravarLuz({ efeito: 1, modoCor: 0, r: 0, g: 0, b: 0, brilho: 21, velocidade: 1 }));
  assert.throws(() => K.gravarSocd(0x2b, 0x2d, 0x02));
  assert.throws(() => K.gravarTecla(3, 0x2a, [0, 0, 0, 4]));   // camada 3 não existe (0/1/2 = padrão/Fn/Fn1)
});

test('interpretação das respostas capturadas', () => {
  const r = (s) => { const m = new Uint8Array(64); m.set(bytes(s)); return m; };
  assert.equal(K.interpretar.bateria(r('09 87 00 00 01 00 02 5c')), 92);
  assert.deepEqual(K.interpretar.luz(r('09 84 01 00 01 00 07 0f 07 ff 00 00 0c 01')),
    { efeito: 0x0f, modoCor: 7, r: 255, g: 0, b: 0, brilho: 12, velocidade: 1 });
  assert.deepEqual(K.interpretar.atuacao(r('09 93 00 00 01 00 05 00 1e 00 c7')), { tecla: 0x1e, passos: 199 });
  assert.deepEqual(K.interpretar.rapid(r('09 99 00 00 01 00 08 00 2b 01 00 03 00 02')), { tecla: 0x2b, ligado: true, pressionar: 3, soltar: 2 });
});

test('transporte ignora confirmação repetida (visto no teclado real em 28/11)', async () => {
  const ouvintes = []; const enviados = [];
  const msg = K.lerTecla(0, 0x01).msg;
  const dev = {
    addEventListener: (_, f) => ouvintes.push(f), removeEventListener() {},
    async sendReport(id, u8) {
      enviados.push(u8);
      const q = lerQuadro(u8);
      const emitir = (x) => setTimeout(() => ouvintes.forEach((f) => f({ reportId: id, data: new DataView(x.buffer) })), 0);
      if (q.ack) return;
      if (q.indice === 2) emitir(montarAck(enviados[0]));          // repetição do ACK do quadro 1
      emitir(montarAck(u8));
      if (q.indice === 5) { // responde com a mesma mensagem, em quadros do "teclado"
        const resp = msg.slice(1); const tams = [14, 14, 14, 14, 7]; let p = 0;
        tams.forEach((t, i) => { const f = new Uint8Array(19); f.set([0x66, 5, i + 1, t]); f.set(resp.subarray(p, p + t), 4);
          let s = 0; for (let j = 0; j < 4 + t; j++) s += f[j]; f[4 + t] = s & 0xff; p += t; emitir(f); });
      }
    },
  };
  const resp = await new Transporte(dev).trocar(msg);
  assert.ok(mensagemValida(resp));
});

test('transporte descarta quadro 5 reenviado de uma resposta anterior (visto no teclado real)', async () => {
  const ouvintes = []; const enviados = []; let trocas = 0; let ultimoD5 = null;
  const dev = {
    addEventListener: (_, f) => ouvintes.push(f), removeEventListener() {},
    async sendReport(id, u8) {
      enviados.push(u8);
      const q = lerQuadro(u8);
      const emitir = (x) => setTimeout(() => ouvintes.forEach((f) => f({ reportId: id, data: new DataView(x.buffer) })), 0);
      if (q.ack) return;
      if (q.indice === 1 && ultimoD5) emitir(ultimoD5);       // lixo da troca anterior chega antes do ACK
      emitir(montarAck(u8));
      if (q.indice === 5) {
        trocas++;
        const pedido = new Uint8Array(64); // reconstrói a mensagem enviada a partir dos 5 quadros
        let p = 0; for (const f of enviados.slice(-9).filter((x) => !lerQuadro(x).ack)) { const d = lerQuadro(f).dados; pedido.set(d, p); p += d.length; }
        const resp = pedido.slice(1); const tams = [14, 14, 14, 14, 7]; p = 0;
        tams.forEach((t, i) => { const f = new Uint8Array(19); f.set([0x66, 5, i + 1, t]); f.set(resp.subarray(p, p + t), 4);
          let s = 0; for (let j = 0; j < 4 + t; j++) s += f[j]; f[4 + t] = s & 0xff; p += t; emitir(f); if (i === 4) ultimoD5 = f; });
      }
    },
  };
  const tr = new Transporte(dev);
  for (const k of [0x01, 0x02, 0x03]) {
    const r = await tr.trocar(K.lerAtuacao(k).msg);
    assert.equal(r[8], k);
  }
  assert.equal(trocas, 3);
});

test('transporte completo contra um teclado simulado com os bytes da captura', async () => {
  // Reproduz a captura do brilho: o "teclado" responde com os quadros reais gravados.
  const log = carregar('captura-10-rgb-brilho-12-para-13.json');
  const reais = log.map((e) => ({ pc: e.tipo.startsWith('ENVIO'), u8: bytes(e.bytes) }));
  const enviadosPeloPC = reais.filter((x) => x.pc).map((x) => hex(x.u8));
  let pos = 0; const ouvintes = []; const enviados = [];
  const dev = {
    addEventListener: (_, f) => ouvintes.push(f), removeEventListener() {},
    async sendReport(id, u8) {
      enviados.push(hex(u8));
      // o "teclado" responde com tudo o que veio dele na captura até o próximo envio do PC
      while (pos < reais.length && reais[pos].pc) pos++;
      const lote = [];
      while (pos < reais.length && !reais[pos].pc) lote.push(reais[pos++].u8);
      for (const q of lote) setTimeout(() => ouvintes.forEach((f) => f({ reportId: id, data: new DataView(q.buffer) })), 0);
    },
  };
  const t = new Transporte(dev);
  t.seq = 2; // a captura começou com seq 2
  const resp = await t.trocar(K.gravarLuz({ efeito: 0x0f, modoCor: 7, r: 255, g: 0, b: 0, brilho: 13, velocidade: 1 }).msg);
  assert.equal(hex(resp).split(' ').slice(0, 14).join(' '), '09 04 01 00 01 00 07 0f 07 ff 00 00 0d 01');
  assert.deepEqual(enviados, enviadosPeloPC.slice(0, enviados.length));
  assert.equal(enviados.length, 10); // 5 quadros + 5 ACKs
  assert.equal(hex(montarAck(bytes('66 05 81 0e 04 01 00 01 00 07 0f 07 ff 00 00 0d 01 00 2a'))), '66 05 81 00 ec 00 00 00 00 00 00 00 00 00 00 00 00 00 00');
});

// ---------- Leitura em páginas, como o site ao conectar (captura-01) ----------
import { paginas } from '../src/teclado/camadas.mjs';
test('leitura em páginas: pedidos 83 (3 camadas), 93 e 99 idênticos aos que o site mandou', () => {
  const doSite = mensagensDoPC(carregar('captura-01-leitura-inicial.json')).map((x) => hex(x.msg));
  const confere = (nome, cmds) => {
    for (const c of cmds) assert.ok(doSite.includes(hex(c.msg)), `${nome}: ${hex(c.msg.subarray(0, 12))} não está na captura`);
  };
  const pag = (n, f) => paginas(n).map((ks, i, t) => f(ks, i, t.length));
  confere('função camada 0', pag(K.POR_PAGINA.tecla, (ks, i, n) => K.lerTeclasPagina(0, ks, i, n)));
  confere('função camada Fn', pag(K.POR_PAGINA.tecla, (ks, i, n) => K.lerTeclasPagina(1, ks, i, n)));
  confere('função camada Fn1', pag(K.POR_PAGINA.tecla, (ks, i, n) => K.lerTeclasPagina(2, ks, i, n)));
  confere('acionamento', pag(K.POR_PAGINA.atuacao, (ks, i, n) => K.lerAtuacoes(ks, i, n)));
  confere('Rapid Trigger', pag(K.POR_PAGINA.rapid, (ks, i, n) => K.lerRapids(ks, i, n)));
});

test('leitura em páginas: respostas capturadas viram uma entrada por tecla', () => {
  const resp = (cmd, len, dados) => { const r = new Uint8Array(64); r.set([0x09, cmd, 0, 0, 9, 0, len, ...dados]); return r; };
  // primeira página de cada resposta na captura-01
  const t = K.interpretar.teclas(resp(0x83, 54, bytes('00 01 00 00 00 29 00 02 00 00 00 3a 00 03 00 00 00 3b 00 04 00 00 00 3c 00 05 00 00 00 3d 00 06 00 00 00 3e 00 07 00 00 00 3f 00 08 00 00 00 40 00 09 00 00 00 41')));
  assert.equal(t.length, 9); assert.deepEqual(t[0], { tecla: 1, codigo: [0, 0, 0, 0x29] });   // Esc
  const a = K.interpretar.atuacoes(resp(0x93, 55, bytes('00 01 00 c8 00 00 02 00 c8 00 00 03 00 c8 00 00 04 00 c8 00 00 05 00 c8 00 00 06 00 c8 00 00 07 00 c8 00 00 08 00 c8 00 00 09 00 c8 00 00 0a 00 c8 00 00 0b 00 c8 00')));
  assert.equal(a.length, 11); assert.deepEqual(a[10], { tecla: 0x0b, passos: 200 });            // 1,0 mm
  const r = K.interpretar.rapids(resp(0x99, 56, bytes('00 01 00 00 00 00 00 00 00 02 00 00 00 00 00 00 00 03 00 00 00 00 00 00 00 04 00 00 00 00 00 00 00 05 00 00 00 00 00 00 00 06 00 00 00 00 00 00 00 07 00 00 00 00 00 00')));
  assert.equal(r.length, 7); assert.deepEqual(r[6], { tecla: 7, ligado: false, pressionar: 0, soltar: 0 });
});

test('páginas para teclados grandes (até 108 teclas) passam na validação', () => {
  const ks = Array.from({ length: 7 }, (_, i) => i + 1);
  assert.doesNotThrow(() => K.lerZonasMortas(ks, 15, 16));
  assert.doesNotThrow(() => K.lerCores(ks, 9, 10));
  assert.doesNotThrow(() => K.gravarCores(ks.map((k) => ({ tecla: k, cor: [1, 2, 3] })), 9, 10));
  assert.throws(() => K.lerAtuacoes(Array.from({ length: 12 }, (_, i) => i + 1), 0, 1), /página/);   // 12 > 11 por página
});
