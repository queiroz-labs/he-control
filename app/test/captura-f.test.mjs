// Captura de 29/11/2026 (captura-F-*): mídia/mouse/atalhos, DKS contínuo, várias macros com repetição e todas as taxas de retorno.
// Cada gravação montada pelo app tem de sair IGUAL, byte a byte, à que o site enviou sob a mesma marca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerQuadro } from '../src/protocolo/transporte.mjs';
import * as K from '../src/protocolo/k767.mjs';

const ARQ = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'capturas', 'captura-F-ritmo-midia-atalhos-dks-macros-polling.json');
const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join(' ');
const bytes = (s) => Uint8Array.from(s.trim().split(/\s+/), (h) => parseInt(h, 16));

const porMarca = (() => {
  const out = {}; const buf = { PC: [], TEC: [] }; const ultimo = { PC: '', TEC: '' };
  for (const e of JSON.parse(readFileSync(ARQ, 'utf8'))) {
    if (e.reportId !== '0x09' || !e.bytes) continue;
    const lado = e.tipo.startsWith('ENVIO') ? 'PC' : 'TEC';
    const q = lerQuadro(bytes(e.bytes)); if (!q || q.ack) continue;
    if (q.indice !== 1 && ultimo[lado] === e.bytes) continue;   // quadro reenviado
    ultimo[lado] = e.bytes;
    if (q.indice === 1) buf[lado] = [];
    buf[lado].push(...q.dados);
    if (q.indice === 5) {
      const m = Uint8Array.from(lado === 'TEC' ? [0x09, ...buf[lado]] : buf[lado]);
      if (m.length === 64 && lado === 'PC' && !(m[1] & 0x80)) (out[e.marca] ||= []).push(hex(m));
    }
  }
  return out;
})();
const igual = (marca, ...cmds) => assert.deepEqual(cmds.map((c) => hex(c.msg)), porMarca[marca], marca);
const G = 0x2f, H = 0x30, J = 0x31, Kk = 0x32;
const esp = Object.fromEntries(K.CODIGOS_ESPECIAIS.map((e) => [e.n, e.c]));

test('mídia, mouse e brilho da tela iguais ao site', () => {
  const casos = {
    'V Mouse Right': 'Clique direito do mouse', 'V Mouse Middle': 'Clique do meio do mouse', 'V Mouse Forward': 'Mouse: avançar',
    'V Mouse Back': 'Mouse: voltar', 'V Play/Pause': 'Play/Pause', 'V System Multimedia': 'Player de mídia', 'V Mute': 'Mudo',
    'V Pause': 'Parar (Stop)', 'V Previous': 'Faixa anterior', 'V Next': 'Próxima faixa', 'V Volume Down': 'Volume −',
    'V Browser': 'Navegador', 'V Email': 'E-mail', 'V My Computer': 'Meu computador', 'V Favorite': 'Favoritos', 'W Brightness Down': 'Brilho da tela −',
  };
  for (const [marca, nome] of Object.entries(casos)) igual(marca, K.gravarTecla(2, G, esp[nome]));
});

test('atalhos do Windows e teclas comuns iguais ao site', () => {
  const atalhos = {
    'W Win+Tab': 'Win + Tab (visão de tarefas)', 'W Ctrl+Win+NumEnter': 'Ctrl + Win + Enter (Narrador)', 'W Win+T': 'Win + T (barra de tarefas)',
    'W Win+A': 'Win + A (central de ações)', 'W Win+E': 'Win + E (Explorador)', 'W Win+I': 'Win + I (Configurações)', 'W Win+L': 'Win + L (bloquear o PC)',
    'W Win+K': 'Win + K (conectar)', 'W Win+B': 'Win + B (bandeja)', 'W Win+G': 'Win + G (Game Bar)', 'W Win+R': 'Win + R (Executar)',
    'W Win+S': 'Win + S (Pesquisar)', 'W Win+U': 'Win + U (acessibilidade)', 'W Win+X': 'Win + X (menu Iniciar avançado)', 'W Win+ponto': 'Win + . (emojis)',
    'W Win+igual': 'Win + = (lupa)', 'W Ctrl+Esc': 'Ctrl + Esc (menu Iniciar)', 'W Alt+Tab': 'Alt + Tab', 'W Alt+F4': 'Alt + F4 (fechar janela)',
    'W Alt+Esc': 'Alt + Esc', 'W Ctrl+igual': 'Ctrl + = (zoom +)', 'W Ctrl+menos': 'Ctrl + − (zoom −)', 'W Ctrl+Alt+Del': 'Ctrl + Alt + Delete',
  };
  for (const [marca, nome] of Object.entries(atalhos)) igual(marca, K.gravarTecla(2, G, esp[nome]));
  igual('W Direita Windows', K.gravarTecla(2, G, [0, 0x80, 0, 0]));
  const comuns = { 'U Num 1': 0x59, 'U App': 0x65, 'U PrtSc': 0x46, 'U Num Enter': 0x58 };
  for (const [marca, uso] of Object.entries(comuns)) igual(marca, K.gravarTecla(2, G, [0, 0, 0, uso]));
  igual('U R-Shift', K.gravarTecla(2, G, [0, 0x20, 0, 0]));
  igual('U Direita Alt', K.gravarTecla(2, G, [0, 0x40, 0, 0]));
  igual('X restaurar G', K.gravarTecla(2, G, [0, 0, 0, 0x0a]));
  igual('X restaurar Q', K.gravarTecla(2, 0x1d, [0, 0, 0, 0x14]));
});

test('DKS com disparo contínuo igual ao site', () => {
  igual('Y1 DKS G 1 continuo p1-p4, 2 continuo p2-p3 salvar', K.gravarDks(G, [200, 600, 600, 200], [
    { codigo: [0, 0, 0, 0x1e], marcas: K.DKS_CONTINUO.todo }, { codigo: [0, 0, 0, 0x1f], marcas: K.DKS_CONTINUO.fundo },
    { codigo: null, marcas: [0, 0, 0, 0] }, { codigo: null, marcas: [0, 0, 0, 0] }]));
});

// Os dois modelos do site, ação por ação (L-Ctrl = 0xE0, L-Shift = 0xE1).
const a = (uso, soltar, atrasoMs) => ({ uso, soltar, atrasoMs });
const COPIAR_URL = { nome: 'Copiar URL atual', acoes: [a(0xe0, 0, 20), a(0x0f, 0, 20), a(0x0f, 1, 20), a(0xe0, 1, 50), a(0xe0, 0, 20), a(0x06, 0, 20), a(0x06, 1, 20), a(0xe0, 1, 1)] };
const ELIMINAR = { nome: 'Eliminar linha atual', acoes: [a(0x4a, 0, 20), a(0x4a, 1, 50), a(0xe1, 0, 20), a(0x4d, 0, 20), a(0x4d, 1, 20), a(0xe1, 1, 50), a(0x2a, 0, 20), a(0x2a, 1, 1)] };

test('várias macros, com modificadores e em várias páginas, iguais ao site', () => {
  igual('Z1 macro 1 Copiar URL (Ctrl+L, Ctrl+C) salvar', ...K.gravarMacros([COPIAR_URL]));
  igual('Z2 macro 2 Eliminar linha salvar', ...K.gravarMacros([COPIAR_URL, ELIMINAR]));
  igual('Z9 apagar macro 1 (fica a 2)', ...K.gravarMacros([ELIMINAR]));
  igual('Z10 apagar macro restante', ...K.gravarMacros([]));
});

test('ligar macro a uma tecla com cada tipo de repetição', () => {
  igual('Z4 vincular macro 2 a G loop 3 vezes', K.gravarTecla(0, G, K.codigoMacro(1, 1, 1)));   // o "3" não pegou no site: foi 1 vez
  igual('Z5 vincular macro 2 a H loop 3 vezes', K.gravarTecla(0, H, K.codigoMacro(1, 1, 3)));
  igual('Z6 vincular macro 2 a J segurar repete', K.gravarTecla(0, J, K.codigoMacro(1, 4)));
  igual('Z7 vincular macro 2 a K ate outra tecla', K.gravarTecla(0, Kk, K.codigoMacro(1, 2)));
  igual('Z8 desvincular G H J K', ...[[G, 0x0a], [H, 0x0b], [J, 0x0d], [Kk, 0x0e]].map(([k, u]) => K.gravarTecla(0, k, [0, 0, 0, u])));
});

test('todas as taxas de retorno iguais ao site', () => {
  const hz = { 125: 0x03, 250: 0x02, 500: 0x01, 4000: 0x05, 8000: 0x04, 2000: 0x06 };
  for (const [h, v] of Object.entries(hz)) igual('P ' + h, K.gravarPolling(v));
});

test('lista de permitidos: macro e DKS fora do capturado continuam bloqueados', () => {
  assert.throws(() => K.gravarTecla(0, G, [0x03, 3, 0, 0]), /permitidos/);          // modo de repetição desconhecido
  assert.throws(() => K.gravarTecla(0, G, [0x03, 2, 5, 0]), /permitidos/);          // "até outra tecla" não leva contagem
  assert.throws(() => K.gravarDks(G, [200, 600, 600, 200], Array(4).fill({ codigo: [0, 0, 0, 0x1e], marcas: [0x06, 0, 0, 0] })), /permitidos/);
});

test('bateria: porcentagem e estado de carga (respostas vistas no teclado)', () => {
  const r = (pct, flag) => { const m = new Uint8Array(64); m.set([0x09, 0x87, 0, 0, 1, 0, 2, pct, flag]); return m; };
  assert.deepEqual([K.interpretar.bateria(r(0x58, 0x10)), K.interpretar.carregando(r(0x58, 0x10))], [88, true]);
  assert.deepEqual([K.interpretar.bateria(r(0x3b, 0x00)), K.interpretar.carregando(r(0x3b, 0x00))], [59, false]);
});
