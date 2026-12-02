// Gerado a partir de capturas/mapa-teclas.json (leitura do teclado real).
// Nomes e códigos de fábrica do K767 por índice de tecla (os índices são os mesmos em todos os modelos do site).
const LINHAS_K767 = [
  [{ k: 0x01, r: "Esc", w: 1, padrao: [0, 0, 0, 41] }, { vazio: 0.5 }, { k: 0x02, r: "F1", w: 1, padrao: [0, 0, 0, 58] }, { k: 0x03, r: "F2", w: 1, padrao: [0, 0, 0, 59] }, { k: 0x04, r: "F3", w: 1, padrao: [0, 0, 0, 60] }, { k: 0x05, r: "F4", w: 1, padrao: [0, 0, 0, 61] }, { vazio: 0.5 }, { k: 0x06, r: "F5", w: 1, padrao: [0, 0, 0, 62] }, { k: 0x07, r: "F6", w: 1, padrao: [0, 0, 0, 63] }, { k: 0x08, r: "F7", w: 1, padrao: [0, 0, 0, 64] }, { k: 0x09, r: "F8", w: 1, padrao: [0, 0, 0, 65] }, { vazio: 0.5 }, { k: 0x0a, r: "F9", w: 1, padrao: [0, 0, 0, 66] }, { k: 0x0b, r: "F10", w: 1, padrao: [0, 0, 0, 67] }, { k: 0x0c, r: "F11", w: 1, padrao: [0, 0, 0, 68] }, { k: 0x0d, r: "F12", w: 1, padrao: [0, 0, 0, 69] }, { vazio: 0.75 }, { k: 0x63, r: "Delete", w: 1, padrao: [0, 0, 0, 76] }],
  [{ k: 0x0e, r: "`", w: 1, padrao: [0, 0, 0, 53] }, { k: 0x0f, r: "1", w: 1, padrao: [0, 0, 0, 30] }, { k: 0x10, r: "2", w: 1, padrao: [0, 0, 0, 31] }, { k: 0x11, r: "3", w: 1, padrao: [0, 0, 0, 32] }, { k: 0x12, r: "4", w: 1, padrao: [0, 0, 0, 33] }, { k: 0x13, r: "5", w: 1, padrao: [0, 0, 0, 34] }, { k: 0x14, r: "6", w: 1, padrao: [0, 0, 0, 35] }, { k: 0x15, r: "7", w: 1, padrao: [0, 0, 0, 36] }, { k: 0x16, r: "8", w: 1, padrao: [0, 0, 0, 37] }, { k: 0x17, r: "9", w: 1, padrao: [0, 0, 0, 38] }, { k: 0x18, r: "0", w: 1, padrao: [0, 0, 0, 39] }, { k: 0x19, r: "-", w: 1, padrao: [0, 0, 0, 45] }, { k: 0x1a, r: "=", w: 1, padrao: [0, 0, 0, 46] }, { k: 0x1b, r: "Backspace", w: 2, padrao: [0, 0, 0, 42] }, { vazio: 0.25 }, { k: 0x64, r: "Home", w: 1, padrao: [0, 0, 0, 74] }],
  [{ k: 0x1c, r: "Tab", w: 1.5, padrao: [0, 0, 0, 43] }, { k: 0x1d, r: "Q", w: 1, padrao: [0, 0, 0, 20] }, { k: 0x1e, r: "W", w: 1, padrao: [0, 0, 0, 26] }, { k: 0x1f, r: "E", w: 1, padrao: [0, 0, 0, 8] }, { k: 0x20, r: "R", w: 1, padrao: [0, 0, 0, 21] }, { k: 0x21, r: "T", w: 1, padrao: [0, 0, 0, 23] }, { k: 0x22, r: "Y", w: 1, padrao: [0, 0, 0, 28] }, { k: 0x23, r: "U", w: 1, padrao: [0, 0, 0, 24] }, { k: 0x24, r: "I", w: 1, padrao: [0, 0, 0, 12] }, { k: 0x25, r: "O", w: 1, padrao: [0, 0, 0, 18] }, { k: 0x26, r: "P", w: 1, padrao: [0, 0, 0, 19] }, { k: 0x27, r: "[", w: 1, padrao: [0, 0, 0, 47] }, { k: 0x28, r: "]", w: 1, padrao: [0, 0, 0, 48] }, { k: 0x36, r: "Enter", w: 1.5, padrao: [0, 0, 0, 40] }, { vazio: 0.25 }, { k: 0x66, r: "PgUp", w: 1, padrao: [0, 0, 0, 75] }],
  [{ k: 0x2a, r: "Caps", w: 1.75, padrao: [0, 0, 0, 57] }, { k: 0x2b, r: "A", w: 1, padrao: [0, 0, 0, 4] }, { k: 0x2c, r: "S", w: 1, padrao: [0, 0, 0, 22] }, { k: 0x2d, r: "D", w: 1, padrao: [0, 0, 0, 7] }, { k: 0x2e, r: "F", w: 1, padrao: [0, 0, 0, 9] }, { k: 0x2f, r: "G", w: 1, padrao: [0, 0, 0, 10] }, { k: 0x30, r: "H", w: 1, padrao: [0, 0, 0, 11] }, { k: 0x31, r: "J", w: 1, padrao: [0, 0, 0, 13] }, { k: 0x32, r: "K", w: 1, padrao: [0, 0, 0, 14] }, { k: 0x33, r: "L", w: 1, padrao: [0, 0, 0, 15] }, { k: 0x34, r: ";", w: 1, padrao: [0, 0, 0, 51] }, { k: 0x35, r: "'", w: 1, padrao: [0, 0, 0, 52] }, { k: 0x6f, r: "K42", w: 1, padrao: [0, 0, 0, 50] }, { vazio: 1.5 }, { k: 0x67, r: "PgDn", w: 1, padrao: [0, 0, 0, 78] }],
  [{ k: 0x37, r: "L-Shift", w: 1.25, padrao: [0, 2, 0, 0] }, { k: 0x69, r: "K45", w: 1, padrao: [0, 0, 0, 100] }, { k: 0x38, r: "Z", w: 1, padrao: [0, 0, 0, 29] }, { k: 0x39, r: "X", w: 1, padrao: [0, 0, 0, 27] }, { k: 0x3a, r: "C", w: 1, padrao: [0, 0, 0, 6] }, { k: 0x3b, r: "V", w: 1, padrao: [0, 0, 0, 25] }, { k: 0x3c, r: "B", w: 1, padrao: [0, 0, 0, 5] }, { k: 0x3d, r: "N", w: 1, padrao: [0, 0, 0, 17] }, { k: 0x3e, r: "M", w: 1, padrao: [0, 0, 0, 16] }, { k: 0x3f, r: ",", w: 1, padrao: [0, 0, 0, 54] }, { k: 0x40, r: ".", w: 1, padrao: [0, 0, 0, 55] }, { k: 0x41, r: "/?", w: 1, padrao: [0, 0, 0, 56] }, { k: 0x71, r: "\\ _", w: 1, padrao: [0, 0, 0, 135] }, { vazio: 0.25 }, { k: 0x4a, r: "↑", w: 1, padrao: [0, 0, 0, 82] }],
  [{ k: 0x43, r: "L-Ctrl", w: 1.25, padrao: [0, 1, 0, 0] }, { k: 0x44, r: "Win", w: 1.25, padrao: [0, 8, 0, 0] }, { k: 0x45, r: "Alt", w: 1.25, padrao: [0, 4, 0, 0] }, { k: 0x46, r: "Espaço", w: 6.25, padrao: [0, 0, 0, 44] }, { k: 0x48, r: "Fn", w: 1, padrao: [13, 0, 0, 0] }, { k: 0x49, r: "R-Ctrl", w: 1, padrao: [0, 16, 0, 0] }, { vazio: 0.5 }, { k: 0x4c, r: "←", w: 1, padrao: [0, 0, 0, 80] }, { k: 0x4b, r: "↓", w: 1, padrao: [0, 0, 0, 81] }, { k: 0x4d, r: "→", w: 1, padrao: [0, 0, 0, 79] }],
];
const K767 = LINHAS_K767.flat().filter((t) => t.k);
export const ROTULO = Object.fromEntries(K767.map((t) => [t.k, t.r]));
const PADRAO = Object.fromEntries(K767.map((t) => [t.k, t.padrao]));

// Teclas do modelo conectado (mudam quando outro modelo é reconhecido; o K767 é o padrão).
// Cada uma: { k, r (nome), padrao (código de fábrica na camada normal ou null), x, y, w, h (posição no desenho) }
export const TECLAS = [];
export const porIndice = {};
/** Troca o layout: lista = [{ id, x, y, w, h }] na ordem do site (a mesma das leituras em página). */
export function usarLayout(lista) {
  TECLAS.length = 0; for (const k of Object.keys(porIndice)) delete porIndice[k];
  for (const t of lista) {
    if (porIndice[t.id]) continue;   // o site às vezes desenha a mesma tecla duas vezes (ex.: placa 7751)
    const tecla = { k: t.id, r: ROTULO[t.id] ?? '', padrao: PADRAO[t.id] ?? null, x: t.x, y: t.y, w: t.w ?? 1, h: t.h ?? 1 };
    TECLAS.push(tecla); porIndice[t.id] = tecla;
  }
}

/** Coluna (0..16,5) e fileira (0 = de cima … 5 = de baixo) de cada tecla, para o Mural e o modo música — vale para qualquer tamanho de teclado. */
export function posicoesMural() {
  const largura = Math.max(...TECLAS.map((t) => t.x + t.w)) || 1;
  const ys = [...new Set(TECLAS.map((t) => Math.round(t.y * 4) / 4))].sort((a, b) => a - b);
  const fileira = (y) => (ys.length > 1 ? Math.round((ys.indexOf(Math.round(y * 4) / 4) / (ys.length - 1)) * 5) : 0);
  return TECLAS.map((t) => ({ k: t.k, coluna: ((t.x + t.w / 2) / largura) * 16.5, linha: fileira(t.y) }));
}

// Começa no K767-WL-M(PT) (o teclado testado); outro modelo é escolhido ao conectar (teclado/modelos.mjs).
import CATALOGO from './modelos.json' with { type: 'json' };
usarLayout(CATALOGO.modelos['0x12000000001f'].teclas);
