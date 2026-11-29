// Modo música do app: análise de faixas e geração das cores (não envia nada; o envio é o Mural já testado).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bandas, GanhoAutomatico, quadroMusica, hsv } from '../src/mural/musica.mjs';
import { TECLAS, LINHAS } from '../src/teclado/teclas.mjs';

test('faixas: um tom grave acende só as primeiras faixas', () => {
  const freq = new Uint8Array(1024); const taxa = 48000; const hz = 60;
  freq[Math.round(hz / (taxa / 2 / 1024))] = 255;
  const b = bandas(freq, taxa, 16);
  assert.equal(b.length, 16);
  assert.ok(b[0] + b[1] > 0, 'grave apareceu');
  assert.equal(b.slice(4).reduce((s, x) => s + x, 0), 0, 'agudos apagados');
});

test('ganho automático normaliza pelo pico recente', () => {
  const g = new GanhoAutomatico();
  assert.deepEqual(g.aplicar([0.2, 0.1]), [1, 0.5]);
});

test('espectro: nível cheio acende tudo, zero apaga tudo; pulso usa a cor escolhida', () => {
  const linha = {}; LINHAS.forEach((l, i) => l.forEach((t) => { if (t.k) linha[t.k] = i; }));
  const teclas = TECLAS.map((t, i) => ({ k: t.k, coluna: (i % 16), linha: linha[t.k] }));
  const cheio = quadroMusica('espectro', teclas, new Array(16).fill(1), 0);
  assert.ok(Object.values(cheio).every((c) => c.some((v) => v > 0)));
  const vazio = quadroMusica('espectro', teclas, new Array(16).fill(0), 0);
  assert.ok(Object.values(vazio).every((c) => c.every((v) => v === 0)));
  const p = quadroMusica('pulso', teclas, [1, 1, 1, ...new Array(13).fill(0)], 0, [200, 0, 100]);
  assert.deepEqual(p[teclas[0].k], [200, 0, 100]);
  assert.equal(Object.keys(cheio).length, 81);
  assert.deepEqual(hsv(0, 1, 1), [255, 0, 0]);
});
