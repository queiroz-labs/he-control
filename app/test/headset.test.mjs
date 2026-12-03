import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarConfig, guidDoId, PREDEFINICOES } from '../src/headset/eq.mjs';
import { tirarExemplo } from '../src/headset/apo-config.cjs';

const ID = '{0.0.0.00000000}.{8f3c1a2b-1234-4cde-9abc-0123456789ab}';

test('extrai o GUID do id do Windows', () => {
  assert.equal(guidDoId(ID), '{8f3c1a2b-1234-4cde-9abc-0123456789ab}');
  assert.equal(guidDoId('lixo'), null);
});

test('gera config do Equalizer APO com preamp anti-distorção', () => {
  const txt = gerarConfig({ ligado: true, ganhos: PREDEFINICOES['Graves fortes'], dispositivo: guidDoId(ID) });
  const l = txt.trim().split('\r\n');
  assert.equal(l[1], 'Device: {8f3c1a2b-1234-4cde-9abc-0123456789ab}');
  assert.equal(l[2], 'Preamp: -7.0 dB');
  assert.equal(l[3], 'Filter 1: ON PK Fc 31 Hz Gain 7.0 dB Q 1.41');
  assert.equal(l.length, 13);
});

test('desligado não tem filtros; valores fora da faixa são recusados', () => {
  assert.ok(!gerarConfig({ ligado: false, ganhos: PREDEFINICOES['Plano'], dispositivo: guidDoId(ID) }).includes('Filter'));
  assert.throws(() => gerarConfig({ ligado: true, ganhos: [13, 0, 0, 0, 0, 0, 0, 0, 0, 0], dispositivo: guidDoId(ID) }));
  assert.throws(() => gerarConfig({ ligado: true, ganhos: PREDEFINICOES['Plano'], dispositivo: 'Device; rm' }));
});

test('tira o exemplo do instalador do Equalizer APO do config.txt', () => {
  const exemplo = 'Preamp: -6 dB\r\nInclude: example.txt\r\nGraphicEQ: 25 0; 40 0; 63 0; 100 0; 160 0; 250 0; 400 0; 630 0; 1000 0; 1600 0; 2500 0; 4000 0; 6300 0; 10000 0; 16000 0\r\nInclude: he-control.txt\r\n';
  assert.equal(tirarExemplo(exemplo), 'Include: he-control.txt\r\n');
  const proprio = 'Preamp: -6 dB\r\nInclude: meu.txt\r\n';   // sem as três linhas: foi a pessoa que escreveu
  assert.equal(tirarExemplo(proprio), proprio);
});
