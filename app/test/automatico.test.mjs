// Troca automática de modo pelo programa aberto/em foco.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decidirModo, limparRegras, regraAtiva, REGRAS_SUGERIDAS } from '../src/modos/automatico.mjs';

const regras = REGRAS_SUGERIDAS;
/** Simula uma sequência de situações; devolve o modo em cada passo. */
function rodar(inicial, passos) {
  let atual = inicial, auto = null; const saida = [];
  for (const p of passos) {
    if (p.manual) { atual = p.manual; saida.push(atual); continue; }
    const d = decidirModo({ regras, abertos: p.abertos ?? [], foco: p.foco ?? null, atual, auto });
    if (d.aplicar) atual = d.aplicar;
    auto = d.auto; saida.push(atual);
  }
  return saida;
}

test('abriu o CS2 → modo CS2; fechou → volta ao modo de antes', () => {
  assert.deepEqual(rodar('padrao', [{ abertos: ['explorer.exe'] }, { abertos: ['CS2.EXE'] }, { abertos: ['cs2.exe'] }, { abertos: [] }]),
    ['padrao', 'cs2', 'cs2', 'padrao']);
});

test('Spotify só vale em foco; ao sair do foco volta', () => {
  assert.deepEqual(rodar('filmes', [{ abertos: ['Spotify.exe'], foco: 'chrome.exe' }, { abertos: ['Spotify.exe'], foco: 'Spotify.exe' }, { abertos: ['Spotify.exe'], foco: 'chrome.exe' }]),
    ['filmes', 'musica', 'filmes']);
});

test('com o CS2 aberto, focar o Spotify não troca (a regra de cima vale); fechar o CS2 com Spotify em foco → Música', () => {
  assert.deepEqual(rodar('padrao', [
    { abertos: ['cs2.exe', 'Spotify.exe'], foco: 'cs2.exe' },
    { abertos: ['cs2.exe', 'Spotify.exe'], foco: 'Spotify.exe' },
    { abertos: ['Spotify.exe'], foco: 'Spotify.exe' },
    { abertos: ['Spotify.exe'], foco: 'explorer.exe' },
  ]), ['cs2', 'cs2', 'musica', 'padrao']);   // ao fim volta ao modo de ANTES do primeiro jogo
});

test('troca à mão é respeitada até a situação mudar', () => {
  assert.deepEqual(rodar('padrao', [{ abertos: ['cs2.exe'] }, { manual: 'imersivo' }, { abertos: ['cs2.exe'] }, { abertos: [] }]),
    ['cs2', 'imersivo', 'imersivo', 'padrao']);
});

test('app aberto com o CS2 já no modo CS2: ao fechar o jogo volta ao Padrão', () => {
  assert.deepEqual(rodar('cs2', [{ abertos: ['cs2.exe'] }, { abertos: [] }]), ['cs2', 'padrao']);
  assert.deepEqual(rodar(null, [{ abertos: ['cs2.exe'] }, { abertos: [] }]), ['cs2', 'padrao']);
});

test('sem regras ativas nada acontece', () => {
  assert.deepEqual(rodar('padrao', [{ abertos: ['notepad.exe'] }, { abertos: [] }]), ['padrao', 'padrao']);
  assert.equal(regraAtiva(regras, [], null), null);
});

test('limparRegras: tira inválidas, repetidas e modos que não existem', () => {
  const ids = new Set(['cs2', 'musica']);
  assert.deepEqual(limparRegras([
    { exe: 'cs2.exe', modo: 'cs2' }, { exe: 'CS2.exe', modo: 'musica' }, { exe: 'x', modo: 'cs2' },
    { exe: 'a\\b.exe', modo: 'cs2' }, { exe: 'jogo.exe', modo: 'naoexiste' }, { exe: 'Spotify.exe', modo: 'musica', quando: 'em-foco' },
  ], ids), [{ exe: 'cs2.exe', modo: 'cs2', quando: 'aberto' }, { exe: 'Spotify.exe', modo: 'musica', quando: 'em-foco' }]);
});
