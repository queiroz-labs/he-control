// Modos de conexão do K767: reconhecer cabo / 2.4G / Bluetooth e só gravar onde já foi conferido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../src/protocolo/k767.mjs';

const CONFIG = [{ usagePage: 0xff60, usage: 0x61 }];
const aparelho = (pid, collections = CONFIG) => ({ vendorId: 0x372e, productId: pid, collections });
const RECEPTOR = 0x106c, CABO = 0x105b;

test('IDs capturados: receptor 2.4G e cabo', () => {
  assert.equal(K.identificarConexao(aparelho(RECEPTOR)).modo, '2.4G');
  assert.equal(K.identificarConexao(aparelho(CABO)).modo, 'cabo');
  assert.equal(K.identificarConexao(aparelho(0x1234)), null);
  assert.equal(K.identificarConexao({ vendorId: 0x046d, productId: RECEPTOR }), null);
});

test('Bluetooth (BLE, 3554:F533): reconhecido, mas sem configuração', () => {
  const b = { vendorId: 0x3554, productId: 0xf533, collections: [{ usagePage: 0x0c, usage: 1 }] };
  const c = K.identificarConexao(b);
  assert.equal(c.modo, 'bluetooth');
  assert.equal(c.config, 'indisponivel');
  assert.equal(K.temConfig(b), false);
  assert.equal(K.escolherAparelho([b]), null);   // não tem FF60: não é aberto pelo WebHID
  assert.equal(K.permitidoNoModo(c, K.lerBateria().msg), false);
});

test('um filtro por modo, sempre na interface de configuração', () => {
  assert.equal(K.FILTROS.length, K.CONEXOES.length);
  for (const f of K.FILTROS) { assert.equal(f.usagePage, 0xff60); assert.equal(f.usage, 0x61); }
  assert.ok(K.FILTROS.some((f) => f.productId === CABO));
});

test('preferência: cabo → 2.4G; ignora aparelhos sem interface de configuração', () => {
  const r = aparelho(RECEPTOR), c = aparelho(CABO);
  assert.equal(K.escolherAparelho([r, c]), c);
  assert.equal(K.escolherAparelho([r]), r);
  assert.equal(K.escolherAparelho([aparelho(CABO, [{ usagePage: 1, usage: 6 }]), r]), r);
  assert.equal(K.escolherAparelho([aparelho(0x1234)]), null);
  assert.equal(K.escolherAparelho([]), null);
});

test('gravação só onde foi conferida; leitura em so-leitura', () => {
  const ler = K.lerBateria().msg, gravar = K.gravarEfeito(0x0f).msg;
  const r24 = K.identificarConexao(aparelho(RECEPTOR)), cabo = K.identificarConexao(aparelho(CABO));
  assert.ok(K.permitidoNoModo(r24, ler));
  assert.ok(K.permitidoNoModo(r24, gravar));
  // cabo: transporte "direto" (lido do site); liberado depois que a leitura completa bateu com o receptor (01/12)
  assert.equal(cabo.config, 'confirmado');
  assert.equal(cabo.transporte, 'direto');
  assert.ok(K.permitidoNoModo(cabo, ler));
  assert.ok(K.permitidoNoModo(cabo, gravar));
  assert.ok(K.permitidoNoModo({ config: 'so-leitura' }, ler));
  assert.equal(K.permitidoNoModo({ config: 'so-leitura' }, gravar), false);
  assert.equal(K.permitidoNoModo({ config: 'indisponivel' }, ler), false);
  assert.equal(K.permitidoNoModo(null, ler), false);
});

// ---------- Transporte pelo cabo (modo "Wired" do site) ----------
import { TransporteCabo, mensagemValida } from '../src/protocolo/transporte.mjs';
import { TECLAS } from '../src/teclado/teclas.mjs';
const TECLAS_TODAS = TECLAS.map((t) => t.k);

/** Teclado simulado no cabo: `responder(msg63)` devolve os relatórios (63 bytes, sem o 0x09) a mandar de volta. */
function tecladoCabo(responder) {
  const ouvintes = [], enviados = [];
  const dev = {
    addEventListener: (_, f) => ouvintes.push(f), removeEventListener() {},
    async sendReport(id, u8) {
      enviados.push({ id, u8: Uint8Array.from(u8) });
      for (const r of responder(u8)) setTimeout(() => ouvintes.forEach((f) => f({ reportId: id, data: new DataView(r.buffer) })), 0);
    },
  };
  return { dev, enviados };
}
/** Resposta de bateria: mesma mensagem com o nível em [7] e a carga em [8] (soma refeita). */
function respostaBateria(pct, flags) {
  const m = K.lerBateria().msg.slice(); m[7] = pct; m[8] = flags;
  let s = 0; for (let i = 0; i < 63; i++) s += m[i]; m[63] = (0xff - (s & 0xff)) & 0xff;
  assert.ok(mensagemValida(m));
  return m.slice(1);
}

test('cabo: mensagem inteira num relatório 0x09 de 63 bytes, sem quadros 0x66', async () => {
  const { dev, enviados } = tecladoCabo(() => [respostaBateria(0x58, 0x10)]);
  const resp = await new TransporteCabo(dev).trocar(K.lerBateria().msg);
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].id, 0x09);
  assert.equal(enviados[0].u8.length, 63);
  assert.deepEqual([...enviados[0].u8], [...K.lerBateria().msg.subarray(1)]);
  assert.equal(resp[0], 0x09);                       // os interpretadores continuam valendo
  assert.equal(K.interpretar.bateria(resp), 88);
  assert.equal(K.interpretar.carregando(resp), true);
});

test('cabo: resposta igual ao pedido é válida (92 com a lista de avançadas vazia, visto no teclado)', async () => {
  const { dev } = tecladoCabo((u8) => [Uint8Array.from(u8)]);
  const pedido = K.lerAvancadas().msg;
  const resp = await new TransporteCabo(dev).trocar(pedido);
  assert.deepEqual([...resp], [...pedido]);
  assert.deepEqual(K.interpretar.avancadas(resp), []);
});

test('cabo: sem resposta → erro de tempo; soma errada é descartada', async () => {
  const { dev } = tecladoCabo(() => { const r = respostaBateria(50, 0); r[62] ^= 1; return [r]; });
  const t = new TransporteCabo(dev, { tempoLimiteMs: 50 });
  await assert.rejects(t.trocar(K.lerBateria().msg), /não respondeu/);
});

// ---------- Fila presa no cabo (visto no teclado em 01/12, depois de reiniciar o PC) ----------
/** Teclado com fila: cada envio devolve primeiro a resposta antiga pendente e depois a nova (eco). */
function tecladoComFila({ atrasaUm = false } = {}) {
  const ouvintes = [], enviados = []; let pendente = Uint8Array.from(K.gravarAtuacao(0x1e, 100).msg.subarray(1)); // eco antigo de outra gravação
  const dev = {
    addEventListener: (_, f) => ouvintes.push(f), removeEventListener() {},
    async sendReport(id, u8) {
      enviados.push(Uint8Array.from(u8));
      const eco = Uint8Array.from(u8);   // nas gravações o teclado devolve o que recebeu
      const sair = atrasaUm ? [pendente] : [pendente, eco];
      pendente = atrasaUm ? eco : null;
      for (const r of sair.filter(Boolean)) setTimeout(() => ouvintes.forEach((f) => f({ reportId: id, data: new DataView(r.buffer) })), 0);
      if (!atrasaUm) pendente = null;
    },
  };
  return { dev, enviados };
}

test('cabo: eco antigo de outra gravação não confirma a gravação atual', async () => {
  const { dev } = tecladoComFila();
  const cmd = K.gravarAtuacao(0x2b, 60).msg;   // A em 0,3 mm; chega antes o eco antigo do W
  const resp = await new TransporteCabo(dev).trocar(cmd);
  assert.deepEqual([...resp], [...cmd]);
});

test('cabo: resposta que só sai no envio seguinte chega com o empurrão (leitura de bateria)', async () => {
  const { dev, enviados } = tecladoComFila({ atrasaUm: true });
  const cmd = K.gravarAtuacao(0x2c, 60).msg;
  const resp = await new TransporteCabo(dev, { tempoLimiteMs: 800 }).trocar(cmd);
  assert.deepEqual([...resp], [...cmd]);
  assert.equal(enviados[1][0], 0x87);          // o 2º envio foi o empurrão (só leitura)
});

// ---------- Mural pelo cabo (formato do site: updateRGB → encode(8, 1, grupos)) ----------
test('Mural pelo cabo: mensagem 08 01 com os grupos, em páginas de 56 bytes', () => {
  const grupos = [{ cor: [255, 0, 0], teclas: [0x1e, 0x2b, 0x2c, 0x2d] }, { cor: [255, 110, 0], teclas: [0x0f, 0x10] }];
  const [m, ...resto] = K.mensagensMuralCabo(grupos);
  assert.equal(resto.length, 0);
  assert.deepEqual([...m.subarray(0, 7)], [0x09, 0x08, 0x01, 0x00, 1, 0, 14]);
  assert.deepEqual([...m.subarray(7, 21)], [255, 0, 0, 4, 0x1e, 0x2b, 0x2c, 0x2d, 255, 110, 0, 2, 0x0f, 0x10]);
  assert.ok(mensagemValida(m));
  // teclado inteiro de uma cor: 4 + 81 = 85 bytes → 2 páginas (56 + 29)
  const todas = K.mensagensMuralCabo([{ cor: [1, 2, 3], teclas: TECLAS_TODAS }]);
  assert.deepEqual(todas.map((x) => [x[4], x[5], x[6]]), [[2, 0, 56], [2, 1, 29]]);
});

test('Mural pelo cabo: cores demais são agrupadas até caber em 255 bytes', () => {
  const arcoIris = Object.fromEntries(TECLAS_TODAS.map((k, i) => [k, [(i * 37) % 256, (i * 91) % 256, (i * 13) % 256]]));
  assert.throws(() => K.mensagensMuralCabo(K.gruposPorCor(arcoIris)), /máx\. 255/);
  const ok = K.mensagensMuralCabo(K.gruposPorCor(K.reduzirCoresMural(arcoIris)));
  assert.ok(ok.length >= 1 && ok.length <= 5);
  assert.ok(ok.every(mensagemValida));
});

test('Mural pelo cabo: transporte manda cada mensagem (63 bytes, report 0x09) sem esperar resposta', async () => {
  const { dev, enviados } = tecladoCabo(() => []);
  const msgs = K.mensagensMuralCabo([{ cor: [9, 9, 9], teclas: TECLAS_TODAS }]);
  await new TransporteCabo(dev).enviarSemConfirmacao(msgs);
  assert.equal(enviados.length, 2);
  assert.ok(enviados.every((e) => e.id === 0x09 && e.u8.length === 63 && e.u8[0] === 0x08));
});

test('tecla Home pode virar F24 (mic na Home) e voltar ao código original', () => {
  assert.ok(K.codigoPermitido([0x00, 0x00, 0x00, 0x73]));            // F24
  assert.deepEqual(K.codigoOriginal(0, 0x64), [0, 0, 0, 0x4a]);       // Home
  assert.equal(K.gravarTecla(0, 0x64, [0x00, 0x00, 0x00, 0x73]).tipo, 'gravar-tecla');
});
