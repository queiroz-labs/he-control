// Catálogo de modelos do site oficial e reconhecimento pelo "UUID" (82 01).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../src/protocolo/k767.mjs';
import { resolverModelo, listarModelos, ativarModelo, UUID_K767, ORDEM_K767 } from '../src/teclado/modelos.mjs';
import { TECLAS, porIndice, posicoesMural } from '../src/teclado/teclas.mjs';
import { paginas, ORDEM_SITE, CAMADAS_ORIGINAIS } from '../src/teclado/camadas.mjs';
import * as M from '../src/modos/modos.mjs';

const voltarAoK767 = () => ativarModelo(resolverModelo(UUID_K767));

test('catálogo: todos os modelos resolvem, com teclas únicas e posições válidas', () => {
  const lista = listarModelos();
  assert.ok(lista.length >= 60);
  for (const m of lista) {
    assert.ok(m.nome && m.teclas.length >= 30, m.uuid);
    assert.ok(m.teclas.every((t) => Number.isFinite(t.x) && Number.isFinite(t.y) && t.w > 0), m.uuid);
  }
  assert.deepEqual(lista.filter((m) => m.testado).map((m) => m.nome), ['K767-WL-M(PT)']);
  assert.equal(resolverModelo('0x150000000014').nome, 'K784-WL');
  assert.equal(resolverModelo('0x16000000000e').nome, 'K784-WL');   // variação: usa o layout do 7767
  assert.equal(resolverModelo('0x999999999999'), null);
});

test('tecla desenhada duas vezes no site (placa 7751) entra uma vez só no app', () => {
  try {
    const m = resolverModelo('0x12000000001c');
    ativarModelo(m);
    assert.equal(new Set(TECLAS.map((t) => t.k)).size, TECLAS.length);
    assert.equal(new Set(ORDEM_SITE).size, ORDEM_SITE.length);
    assert.equal(TECLAS.length, new Set(m.teclas.map((t) => t.id)).size);
  } finally { voltarAoK767(); }
});

test('K767-WL-M(PT): ordem de página do site igual à que o app sempre usou', () => {
  const k = resolverModelo(UUID_K767);
  assert.deepEqual(k.teclas.map((t) => t.id), ORDEM_K767);
  assert.equal(k.teclas.length, 81);
});

test('reconhecimento: pedido 82 01 igual à captura e resposta capturada → K767-WL-M(PT)', () => {
  const m = K.lerModelo().msg;
  assert.deepEqual([...m.subarray(0, 13)], [0x09, 0x82, 0x01, 0x00, 0x01, 0x00, 0x06, 0, 0, 0, 0, 0, 0]);   // captura-01
  const resp = new Uint8Array(64); resp.set([0x09, 0x82, 0x01, 0x00, 0x01, 0x00, 0x06, 0x12, 0, 0, 0, 0, 0x1f]);   // resposta capturada
  assert.equal(K.interpretar.modelo(resp), '0x12000000001f');
  assert.equal(resolverModelo(K.interpretar.modelo(resp)).nome, 'K767-WL-M(PT)');
});

test('trocar de modelo troca teclas, ordem de página e padrões; voltar ao K767 restaura', () => {
  try {
    const m68 = resolverModelo('0x120000000011');
    ativarModelo(m68, { 0: { 1: [0, 0, 0, 41] } });
    assert.equal(TECLAS.length, m68.teclas.length);
    assert.deepEqual(ORDEM_SITE, m68.teclas.map((t) => t.id));
    assert.equal(paginas(11).flat().length, m68.teclas.length);
    assert.deepEqual(CAMADAS_ORIGINAIS[0], { 1: [0, 0, 0, 41] });
    assert.deepEqual(CAMADAS_ORIGINAIS[1], {});   // camadas Fn de outro modelo: só depois de ler o teclado
    const pos = posicoesMural();
    assert.ok(pos.every((p) => p.coluna >= 0 && p.coluna <= 16.5 && p.linha >= 0 && p.linha <= 5));
  } finally { voltarAoK767(); }
  assert.equal(TECLAS.length, 81);
  assert.deepEqual(K.codigoOriginal(0, 0x64), [0, 0, 0, 0x4a]);
});

test('modos funcionam num teclado pequeno (35 teclas, sem Home): sem erro e só com as teclas dele', () => {
  try {
    const pequeno = resolverModelo('0x11000000005c');
    ativarModelo(pequeno);
    const estado = {
      teclas: Object.fromEntries(TECLAS.map((t) => [t.k, { atuacao: 240, rapid: { ligado: false, pressionar: 10, soltar: 10 }, zona: { superior: 0, inferior: 0, ligado: false } }])),
      cores: {}, polling: 0, funcoes: { bloqueioWin: 0, baixoConsumo: 0 }, luz: { efeito: 1, modoCor: 0, r: 0, g: 0, b: 0, brilho: 10, velocidade: 1 },
    };
    for (const modo of M.MODOS) {
      const passos = M.planejarTeclado(modo, estado, { indicador: 'mudo' });
      const teclasUsadas = passos.filter((p) => p.cmd.tipo === 'gravar-atuacao').map((p) => (p.cmd.msg[7] << 8) | p.cmd.msg[8]);
      assert.ok(teclasUsadas.every((k) => porIndice[k]), modo.id);
    }
    assert.equal(porIndice[0x64], undefined);
  } finally { voltarAoK767(); }
});
