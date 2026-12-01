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
  await assert.rejects(t.enviarSemConfirmacao([]), /Mural/);
});
