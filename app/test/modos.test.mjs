// Modos prontos: comandos válidos, só o que muda, CS2 sem SOCD e EQs dentro do limite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/modos/modos.mjs';
import * as K from '../src/protocolo/k767.mjs';
import { TECLAS, porIndice } from '../src/teclado/teclas.mjs';
import { PREDEFINICOES, LIMITE_DB, gerarConfig } from '../src/headset/eq.mjs';

/** Teclado "de fábrica" parecido com o lido em 01/12: 1,2 mm, sem RT, sem zona morta, roxo fixo. */
function tecladoLido() {
  const teclas = {};
  for (const t of TECLAS) teclas[t.k] = { atuacao: 240, rapid: { ligado: false, pressionar: 10, soltar: 10 }, zona: { superior: 0, inferior: 0, ligado: false } };
  return {
    teclas, cores: {}, polling: 0x00,
    funcoes: { modoMac: 0, bloqueioWin: 0, calibAdaptativa: 1, otimCombo: 1, baixoConsumo: 0, hibernacao: 600 },
    luz: { efeito: 0x01, modoCor: 0, r: 128, g: 0, b: 255, brilho: 12, velocidade: 1 },
  };
}
const aplicar = (modo, e) => { for (const p of M.planejarTeclado(modo, e)) p.depois(e); return e; };
const SO_ESTES = new Set(['gravar-atuacao', 'gravar-rapid', 'gravar-zona-morta', 'gravar-funcao', 'gravar-polling', 'gravar-cores', 'gravar-efeito', 'gravar-luz']);

test('os grupos de teclas existem no layout', () => {
  for (const ks of Object.values(M.GRUPOS)) for (const k of ks) assert.ok(porIndice[k], `tecla 0x${k.toString(16)}`);
  assert.deepEqual(M.GRUPOS.movimento.map((k) => porIndice[k].r), ['W', 'A', 'S', 'D']);
});

test('cada modo gera só comandos permitidos e, aplicado, não gera mais nada', () => {
  for (const modo of M.MODOS) {
    const e = tecladoLido();
    const passos = M.planejarTeclado(modo, e);   // os construtores K.* já validam os limites (lançariam erro)
    for (const p of passos) assert.ok(SO_ESTES.has(p.cmd.tipo), `${modo.id}: ${p.cmd.tipo}`);
    aplicar(modo, e);
    assert.equal(M.planejarTeclado(modo, e).length, 0, `${modo.id} reaplicado`);
  }
});

test('trocar de modo em sequência sempre converge', () => {
  const e = tecladoLido();
  for (const id of ['cs2', 'imersivo', 'filmes', 'cs2', 'musica', 'padrao']) {
    aplicar(M.porId[id], e);
    assert.equal(M.planejarTeclado(M.porId[id], e).length, 0, id);
  }
});

test('todo modo deixa a hibernação em 10 min', () => {
  for (const modo of M.MODOS) {
    const e = tecladoLido(); e.funcoes.hibernacao = 1800;
    assert.equal(aplicar(modo, e).funcoes.hibernacao, 600, modo.id);
  }
});

test('Padrão sobre o teclado atual (1,2 mm, roxo fixo): teclas intactas, só a luz vira cores por tecla roxas', () => {
  const tipos = M.planejarTeclado(M.porId.padrao, tecladoLido()).map((p) => p.cmd.tipo);
  assert.ok(!tipos.some((t) => ['gravar-atuacao', 'gravar-rapid', 'gravar-zona-morta', 'gravar-funcao', 'gravar-polling'].includes(t)));
  assert.equal(tipos.filter((t) => t === 'gravar-cores').length, 8);
  assert.ok(tipos.includes('gravar-efeito'));
});

test('CS2: sem SOCD nem teclas avançadas; WASD 0,3 mm com RT 0,05; 8000 Hz; Win bloqueado', () => {
  const e = aplicar(M.porId.cs2, tecladoLido());
  const tipos = new Set(M.planejarTeclado(M.porId.cs2, tecladoLido()).map((p) => p.cmd.tipo));
  for (const t of ['gravar-socd', 'gravar-avancada', 'apagar-avancada', 'gravar-tecla', 'gravar-macro']) assert.ok(!tipos.has(t), t);
  for (const k of M.GRUPOS.movimento) {
    assert.equal(K.passosParaMm(e.teclas[k].atuacao), 0.3);
    assert.deepEqual(e.teclas[k].rapid, { ligado: true, pressionar: 10, soltar: 10 });
    assert.equal(e.teclas[k].zona.ligado, true);
  }
  assert.equal(K.passosParaMm(e.teclas[0x0f].atuacao), 1);         // tecla 1: evita compra/troca sem querer
  assert.equal(e.teclas[0x0f].rapid.ligado, false);
  assert.equal(K.passosParaMm(e.teclas[0x01].atuacao), 1.5);       // Esc
  assert.equal(K.POLLING[e.polling], '8000 Hz');
  assert.equal(e.funcoes.bloqueioWin, 1);
  assert.equal(e.luz.efeito, 0x13);                                // Modo personalizado
  assert.deepEqual(e.cores[0x1e], [255, 0, 0]);                    // W vermelho
});

test('desligar o Rapid Trigger mantém a sensibilidade e a zona morta mantém os valores', () => {
  const e = aplicar(M.porId.cs2, tecladoLido());
  aplicar(M.porId.padrao, e);
  assert.deepEqual(e.teclas[0x1e].rapid, { ligado: false, pressionar: 10, soltar: 10 });
  assert.deepEqual(e.teclas[0x1e].zona, { superior: 10, inferior: 10, ligado: false });
  assert.equal(K.passosParaMm(e.teclas[0x1e].atuacao), 1.2);
  assert.equal(e.luz.efeito, 0x13);
  assert.deepEqual(e.cores[0x1e], [128, 0, 255]);
});

test('efeito vai em 04 02 e o resto em 04 01, como o site', () => {
  const tipos = M.planejarTeclado(M.porId.musica, tecladoLido()).map((p) => p.cmd.tipo);
  assert.deepEqual(tipos, ['gravar-efeito', 'gravar-luz']);
});

test('EQ de cada modo existe e está dentro de ±12 dB', () => {
  for (const modo of M.MODOS) {
    const g = PREDEFINICOES[modo.fone.eq];
    assert.ok(g, `${modo.id}: EQ "${modo.fone.eq}"`);
    assert.ok(g.every((x) => Math.abs(x) <= LIMITE_DB));
    assert.ok(gerarConfig({ ligado: true, ganhos: g, dispositivo: '{11111111-2222-3333-4444-555555555555}' }).includes('Preamp'));
  }
});

// ---------- Luz do microfone na Home ----------
test('Home mostra o microfone por cima das cores de qualquer modo com cores', () => {
  for (const modo of M.MODOS.filter((m) => m.luz.tipo === 'cores' && m.micNaLuz !== false)) {
    assert.deepEqual(M.coresDoModo(modo, 'ativo')[M.TECLA_MIC], [0, 255, 0], modo.id);
    assert.deepEqual(M.coresDoModo(modo, 'mudo')[M.TECLA_MIC], [255, 0, 0], modo.id);
    const e = aplicar(modo, tecladoLido());
    const so = M.planejarTeclado(modo, e, { indicador: 'mudo' });   // trocar só o mic regrava só as cores
    assert.ok(so.length === 8 && so.every((p) => p.cmd.tipo === 'gravar-cores'), modo.id);
  }
  assert.equal(M.coresDoModo(M.porId.musica, 'mudo'), null);   // Música: a Home vai no quadro do Mural
});

test('comandosCores manda sempre o teclado inteiro em 8 páginas', () => {
  const c = M.comandosCores(M.coresDoModo(M.porId.cs2, 'ativo'));
  assert.equal(c.length, 8);
  assert.deepEqual(c.map((x) => [x.cmd.msg[4], x.cmd.msg[5]]), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [8, i]));
  assert.equal(c.reduce((n, x) => n + x.parte.length, 0), TECLAS.length);
});

// ---------- Meus modos ----------
test('os modos prontos passam na validação de "Meus modos" sem mudar', () => {
  for (const m of M.MODOS) {
    const v = M.validarModo(m);
    assert.deepEqual(M.planejarTeclado(v, tecladoLido()).map((p) => p.cmd.msg.join()), M.planejarTeclado(m, tecladoLido()).map((p) => p.cmd.msg.join()), m.id);
  }
});

test('modo do usuário: cópia do CS2 com outro acionamento; valores fora do limite são recusados', () => {
  const meu = M.copiarModo(M.porId.cs2, 'meu-cs', 'Meu CS');
  meu.grupos.movimento.atuacao = 0.2;
  const e = aplicar(M.validarModo(meu), tecladoLido());
  assert.equal(K.passosParaMm(e.teclas[0x1e].atuacao), 0.2);
  assert.throws(() => M.validarModo({ ...meu, grupos: { ...meu.grupos, movimento: { atuacao: 0.05, rapid: null, zona: null } } }), /atuação/);
  assert.throws(() => M.validarModo({ ...meu, id: 'Nome Com Espaço' }), /identificador/);
  assert.throws(() => M.validarModo({ ...meu, fone: { ganhos: [20, 0, 0, 0, 0, 0, 0, 0, 0, 0] } }), /equalizador/);
  assert.throws(() => M.validarModo({ ...meu, polling: 3000 }), /taxa/);
  const eqProprio = M.validarModo({ ...meu, fone: { ganhos: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], micMudo: true } });
  assert.deepEqual(M.ganhosDoModo(eqProprio), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('Filmes e Música não pintam a Home com a cor do microfone; os outros pintam', () => {
  assert.equal(M.porId.filmes.micNaLuz, false);
  assert.equal(M.porId.musica.micNaLuz, false);
  const filmes = M.coresDoModo(M.porId.filmes, 'mudo');
  assert.deepEqual(filmes[M.TECLA_MIC], filmes[0x1e]);              // Home com a cor do modo (âmbar)
  assert.deepEqual(M.coresDoModo(M.porId.cs2, 'mudo')[M.TECLA_MIC], [255, 0, 0]);
  const meu = M.validarModo({ ...M.copiarModo(M.porId.cs2, 'meu-x', 'Meu'), micNaLuz: false });
  assert.equal(meu.micNaLuz, false);
  assert.equal(M.validarModo(M.copiarModo(M.porId.cs2, 'meu-y', 'Meu 2')).micNaLuz, undefined);
});
