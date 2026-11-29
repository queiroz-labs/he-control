// Captura de 29/11/2026 (captura-B-E-*): teclas avançadas, Fn1, zona morta, cores por tecla, perfis e polling.
// Cada gravação que o app monta tem de sair IGUAL, byte a byte, à que o site enviou sob a mesma marca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerQuadro } from '../src/protocolo/transporte.mjs';
import * as K from '../src/protocolo/k767.mjs';

const ARQ = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'capturas', 'captura-B-E-avancadas-remap-luz-deadzone-perfis-polling.json');
const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join(' ');
const bytes = (s) => Uint8Array.from(s.trim().split(/\s+/), (h) => parseInt(h, 16));

/** marca -> { pc: [mensagens de 64 bytes do PC], tec: [respostas] } */
const porMarca = (() => {
  const log = JSON.parse(readFileSync(ARQ, 'utf8'));
  const out = {}; const buf = { PC: [], TEC: [] };
  for (const e of log) {
    if (e.reportId !== '0x09' || !e.bytes) continue;
    const lado = e.tipo.startsWith('ENVIO') ? 'PC' : 'TEC';
    const q = lerQuadro(bytes(e.bytes)); if (!q || q.ack) continue;
    if (q.indice === 1) buf[lado] = [];
    buf[lado].push(...q.dados);
    if (q.indice === 5) {
      const m = Uint8Array.from(lado === 'TEC' ? [0x09, ...buf[lado]] : buf[lado]);
      const g = (out[e.marca] ||= { pc: [], tec: [] });
      if (m.length === 64) (lado === 'PC' ? g.pc : g.tec).push(m);
    }
  }
  return out;
})();
const escritas = (marca) => porMarca[marca].pc.filter((m) => !(m[1] & 0x80)).map(hex);
const igual = (marca, ...cmds) => assert.deepEqual(cmds.map((c) => hex(c.msg)), escritas(marca), marca);

const tecla = (u) => [0, 0, 0, u];
const G = 0x2f, A = 0x2b, D = 0x2d;

test('MPT, MT, TGL, FIM e DKS iguais ao site', () => {
  igual('D2 MPT G 1/2/3 0.5/1.0/1.5 salvar', K.gravarMpt(G, [
    { codigo: tecla(0x1e), passos: 100 }, { codigo: tecla(0x1f), passos: 200 }, { codigo: tecla(0x20), passos: 300 }]));
  igual('E2 MT G segurar1 clique2 200ms salvar', K.gravarMt(G, tecla(0x1e), tecla(0x1f), 200));
  igual('F2 TGL G tecla1 200ms salvar', K.gravarTgl(G, tecla(0x1e), 200));
  igual('G2 FIM G tecla1 salvar', K.gravarFim(G, tecla(0x1e)));
  const M = K.DKS_MARCA;
  igual('H2 DKS G 1@p1 2@p2 3@p3 4@p4 salvar', K.gravarDks(G, [200, 600, 600, 200], [
    { codigo: tecla(0x1e), marcas: [M, 0, 0, 0] }, { codigo: tecla(0x1f), marcas: [0, M, 0, 0] },
    { codigo: tecla(0x20), marcas: [0, 0, M, 0] }, { codigo: tecla(0x21), marcas: [0, 0, 0, M] }]));
  for (const m of ['D3 MPT G apagar', 'E3 MT G apagar', 'F3 TGL G apagar', 'G3 FIM G apagar', 'H3 DKS G apagar']) igual(m, K.apagarAvancada(G));
});

test('SOCD: os 4 modos e o apagar das duas teclas', () => {
  igual('I2 SOCD A D prioridade A salvar', K.gravarSocd(A, D, 0x03));
  igual('I4 SOCD A D prioridade D salvar', K.gravarSocd(A, D, 0x04));
  igual('I6 SOCD A D todos salvar', K.gravarSocd(A, D, 0x00));
  igual('I3 SOCD apagar', K.apagarAvancada(A), K.apagarAvancada(D));
});

test('leitura das teclas avançadas é interpretada', () => {
  const r = (marca, tipo) => porMarca[marca].tec.find((m) => m[1] === 0x92 && m[3] === tipo);
  const mpt = K.interpretar.avancada(r('D2 MPT G 1/2/3 0.5/1.0/1.5 salvar', 0x05));
  assert.deepEqual(mpt.acoes.map((a) => [a.codigo[3], a.passos]), [[0x1e, 100], [0x1f, 200], [0x20, 300]]);
  const dks = K.interpretar.avancada(r('H2 DKS G 1@p1 2@p2 3@p3 4@p4 salvar', 0x03));
  assert.deepEqual(dks.pontos, [200, 600, 600, 200]);
  assert.deepEqual(dks.acoes[3].marcas, [0, 0, 0, 0x0a]);
  const socd = K.interpretar.avancada(r('I2 SOCD A D prioridade A salvar', 0x04));
  assert.deepEqual([socd.teclas, socd.modo], [[A, D], 0x03]);
  const mt = K.interpretar.avancada(r('E2 MT G segurar1 clique2 200ms salvar', 0x02));
  assert.deepEqual([mt.segurar[3], mt.tocar[3], mt.ms], [0x1e, 0x1f, 200]);
});

test('camada Fn1: teclas especiais iguais ao site', () => {
  const esp = Object.fromEntries(K.CODIGOS_ESPECIAIS.map((e) => [e.n, e.c]));
  igual('J2 Fn1 G -> Volume Up', K.gravarTecla(2, G, esp['Volume +']));
  igual('J3 Fn1 G -> Calculator', K.gravarTecla(2, G, esp['Calculadora']));
  igual('J4 Fn1 G -> Mouse Left', K.gravarTecla(2, G, esp['Clique esquerdo do mouse']));
  igual('J5 Fn1 G -> Win+D', K.gravarTecla(2, G, esp['Win + D (mostrar área de trabalho)']));
  igual('J6 Fn1 G -> Ctrl+Shift+Esc', K.gravarTecla(2, G, esp['Ctrl + Shift + Esc (Gerenciador de Tarefas)']));
  igual('J7 Fn1 G -> Brightness Up', K.gravarTecla(2, G, esp['Brilho da tela +']));
  igual('K16 Fn1', K.gravarTecla(2, G, esp['Fn1']));
  const luz = K.CODIGOS_ESPECIAIS.filter((e) => e.g === 'Iluminação');
  const marcas = Object.keys(porMarca).filter((m) => /^K(0\d|1[0-5]) /.test(m)).sort();
  assert.equal(luz.length, 15);
  // K12 teve um quadro corrompido na captura; as demais 14 conferem byte a byte
  marcas.forEach((m, i) => { if (!m.startsWith('K12')) igual(m, K.gravarTecla(2, G, luz[i].c)); });
});

test('luz completa em outro efeito (Respiração) e troca de efeito', () => {
  igual('L1 efeito Respiracao', K.gravarEfeito(0x02));
  igual('L2 Respiracao brilho 12->13', K.gravarLuz({ efeito: 0x02, modoCor: 7, r: 255, g: 0, b: 0, brilho: 13, velocidade: 1 }));
  igual('L5 Respiracao cor verde predefinida', K.gravarLuz({ efeito: 0x02, modoCor: 0, r: 0, g: 255, b: 0, brilho: 13, velocidade: 2 }));
  igual('L7 efeito Modo personalizado', K.gravarEfeito(0x13));
});

test('cores do Modo personalizado: pintar, apagar uma e limpar todas', () => {
  igual('L8 personalizado pintar G e H (cor atual)', K.gravarCores([{ tecla: G, cor: [255, 0, 0] }, { tecla: 0x30, cor: [255, 0, 0] }]));
  igual('L9 personalizado remover cor G (direito)', K.gravarCores([{ tecla: G, cor: [0, 0, 0] }]));
  // "Limpar todas": 8 páginas com as teclas na mesma ordem em que o site leu
  const leituras = porMarca['L7 efeito Modo personalizado'].pc.filter((m) => m[1] === 0x86);
  const paginas = leituras.map((m) => { const t = []; for (let i = 0; i < m[6]; i += 2) t.push((m[7 + i] << 8) | m[8 + i]); return t; });
  assert.equal(paginas.length, 8);
  // (a página 1 se perdeu na captura por um reenvio de quadros; as outras 7 conferem byte a byte)
  const geradas = paginas.map((ks, p) => hex(K.gravarCores(ks.map((k) => ({ tecla: k, cor: [0, 0, 0] })), p, 8).msg));
  const vistas = escritas('L10 personalizado limpar todas');
  assert.ok(vistas.length >= 7);
  for (const v of vistas) assert.ok(geradas.includes(v), v.slice(0, 40));
  assert.deepEqual(leituras.map(hex), paginas.map((ks, p) => hex(K.lerCores(ks, p, 8).msg)));
});

test('zona morta: gravar e ler', () => {
  igual('N2 G zona morta ligar', K.gravarZonaMorta(G, 26, 25, true));
  igual('N3 G zona morta superior +1', K.gravarZonaMorta(G, 27, 25, true));
  igual('N6 G zona morta desligar', K.gravarZonaMorta(G, 26, 25, false));
  const resp = porMarca['N2 G zona morta ligar'].tec.find((m) => m[1] === 0x96);
  const z = K.interpretar.zonasMortas(resp);
  assert.equal(z.length, 7);
  assert.deepEqual(z[0], { tecla: 1, superior: 26, inferior: 25, ligado: false });
  const pc = porMarca['N2 G zona morta ligar'].pc.find((m) => m[1] === 0x96);
  const ks = []; for (let i = 0; i < pc[6]; i += 2) ks.push((pc[7 + i] << 8) | pc[8 + i]);
  assert.equal(hex(K.lerZonasMortas(ks, pc[5], pc[4]).msg), hex(pc));
});

test('perfil a bordo e taxa de retorno', () => {
  igual('P1 perfil a bordo 1 -> 2', K.gravarPerfil(1));
  igual('P2 perfil a bordo 2 -> 1', K.gravarPerfil(0));
  igual('Q1 polling 2000 -> 1000', K.gravarPolling(0x00));
  igual('Q2 polling 1000 -> 2000', K.gravarPolling(0x06));
  assert.throws(() => K.gravarPolling(0x07), /permitidos/);
  assert.throws(() => K.gravarPerfil(3), /permitidos/);
});

test('lista de permitidos continua bloqueando o que não foi visto', () => {
  assert.throws(() => K.gravarTecla(3, G, tecla(0x0a)), /permitidos/);             // camada 3 não existe
  assert.throws(() => K.gravarTecla(2, G, [0x02, 0, 0, 0x99]), /permitidos/);      // consumer não capturado
  assert.throws(() => K.gravarDks(G, [200, 600, 600, 200], Array(4).fill({ codigo: tecla(0x1e), marcas: [1, 0, 0, 0] })), /permitidos/);
  assert.throws(() => K.gravarZonaMorta(G, 101, 0, true), /permitidos/);
});

test('transporte entrega a leitura de uma tecla SOCD (a tecla vem depois do byte 02; visto no teclado real em 29/11)', async () => {
  const { Transporte, montarAck, mensagemValida } = await import('../src/protocolo/transporte.mjs');
  const ouvintes = [];
  const resposta = K.mensagem(0x92, 0, 0x04, [0x02, 0x00, 0x2b, 0x00, 0x2d, 0x03]);
  const dev = {
    addEventListener: (_, f) => ouvintes.push(f), removeEventListener() {},
    async sendReport(id, u8) {
      const q = lerQuadro(u8);
      const emitir = (x) => setTimeout(() => ouvintes.forEach((f) => f({ reportId: id, data: new DataView(x.buffer) })), 0);
      if (q.ack) return;
      emitir(montarAck(u8));
      if (q.indice === 5) {
        const r = resposta.slice(1); let p = 0;
        [14, 14, 14, 14, 7].forEach((t, i) => { const f = new Uint8Array(19); f.set([0x66, 5, i + 1, t]); f.set(r.subarray(p, p + t), 4);
          let s = 0; for (let j = 0; j < 4 + t; j++) s += f[j]; f[4 + t] = s & 0xff; p += t; emitir(f); });
      }
    },
  };
  for (const k of [A, D]) {
    const r = await new Transporte(dev, { tempoLimiteMs: 500 }).trocar(K.lerAvancada(k).msg);
    assert.ok(mensagemValida(r));
    assert.deepEqual(K.interpretar.avancada(r).teclas, [A, D]);
  }
});
