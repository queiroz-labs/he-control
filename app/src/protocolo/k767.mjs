// Comandos do K767-WL-M (ver PROTOCOLO_K767.md).
// REGRA: aqui só existem comandos que o site oficial enviou nas capturas.
// Tudo que não está aqui é impossível de enviar pelo app.

import { TAM_MSG } from './transporte.mjs';
import { CAMADAS_ORIGINAIS } from '../teclado/camadas.mjs';

import LISTA_CONEXOES from './conexoes.json' with { type: 'json' };

export const VID = 0x372e;
export const PID = 0x106c;          // receptor 2.4G (o primeiro modo suportado)
export const USAGE_PAGE = 0xff60;
export const USAGE = 0x61;

// ---------- Modos de conexão (cabo, 2.4G, Bluetooth) ----------
// Cada modo tem o próprio VID/PID. "config" diz o que o app pode fazer nele:
//   confirmado   → lê e grava (protocolo conferido nesse modo)
//   so-leitura   → só comandos de leitura, até a gravação ser conferida
//   indisponivel → o aparelho é reconhecido, mas não tem a interface de configuração
export const CONEXOES = Object.freeze(LISTA_CONEXOES.map((c) => Object.freeze({ ...c })));
const PREFERENCIA = ['cabo', '2.4G', 'bluetooth'];

/** Filtros para navigator.hid.requestDevice: um por modo, sempre na interface de configuração. */
export const FILTROS = CONEXOES.map((c) => ({ vendorId: c.vid, productId: c.pid, usagePage: USAGE_PAGE, usage: USAGE }));

/** Devolve o modo de conexão do aparelho (ou null se não for o K767). */
export const identificarConexao = (dev) => CONEXOES.find((c) => c.vid === dev?.vendorId && c.pid === dev?.productId) ?? null;

/** O aparelho tem a interface de configuração (0xFF60/0x61)? */
export const temConfig = (dev) => !!dev?.collections?.some((c) => c.usagePage === USAGE_PAGE && c.usage === USAGE);

/** Entre os aparelhos presentes, escolhe o melhor: cabo → 2.4G → Bluetooth, só os que têm a interface de configuração. */
export function escolherAparelho(lista) {
  const validos = lista.filter((d) => identificarConexao(d) && temConfig(d));
  const ordem = (d) => PREFERENCIA.indexOf(identificarConexao(d).modo);
  return validos.sort((a, b) => ordem(a) - ordem(b))[0] ?? null;
}

/** O modo permite este comando? Leitura (bit 0x80) vale em confirmado e so-leitura; gravação só em confirmado. */
export function permitidoNoModo(conexao, msg) {
  if (!conexao || conexao.config === 'indisponivel') return false;
  return conexao.config === 'confirmado' || (msg[1] & 0x80) !== 0;
}

/** Monta a mensagem lógica de 64 bytes. */
export function mensagem(cmd, p1, p2, dados = [], { nPag = 1, pag = 0 } = {}) {
  const m = new Uint8Array(TAM_MSG);
  m[0] = 0x09; m[1] = cmd; m[2] = p1; m[3] = p2; m[4] = nPag; m[5] = pag; m[6] = dados.length;
  m.set(dados, 7);
  let s = 0; for (let i = 0; i < 63; i++) s += m[i];
  m[63] = (0xff - (s & 0xff)) & 0xff;
  return m;
}

const u16 = (v) => [(v >> 8) & 0xff, v & 0xff];
const ler16 = (m, i) => (m[i] << 8) | m[i + 1];
const dadosDe = (r) => r.subarray(7, 7 + r[6]);
const emBlocos = (r, n) => { const d = dadosDe(r), l = []; for (let i = 0; i + n <= d.length; i += n) l.push(d.subarray(i, i + n)); return l; };

function exigir(cond, texto) { if (!cond) throw new Error('Bloqueado pela lista de permitidos: ' + texto); }
const inteiro = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

// ---------- Constantes confirmadas ----------
// Efeitos capturados um a um em 28/11 (captura-A-*). 0x13 = Modo personalizado (cores por tecla).
export const EFEITOS = {
  0x00: 'Desligado', 0x01: 'Cor fixa (Steady)', 0x02: 'Respiração', 0x03: 'Arco-íris dos sonhos', 0x04: 'Disparo instantâneo',
  0x05: 'Caminhando na chuva', 0x06: 'Roda arco-íris', 0x07: 'Ondas ao apertar', 0x08: 'Noite estrelada', 0x09: 'Rastro na neve',
  0x0a: 'Fluxo contínuo', 0x0b: 'Ondas que seguem', 0x0c: 'Sombra que segue', 0x0d: 'Onda senoidal', 0x0e: 'Varredura esquerda-direita',
  0x0f: 'Moinho giratório (Spinning Windmill)', 0x10: 'Cachoeira colorida', 0x11: 'Flores desabrochando', 0x12: 'Tempestade giratória',
  0x13: 'Modo personalizado',
};

// Funções básicas (captura-A-*, marcas C1/C2). Cada uma: gravar 04 SUB 00 + valor; ler 84 SUB 00.
export const FUNCOES = {
  modoMac:        { sub: 0x11, nome: 'Modo Mac', bytes: 1 },
  bloqueioWin:    { sub: 0x15, nome: 'Bloquear tecla Win', bytes: 1 },
  calibAdaptativa:{ sub: 0x19, nome: 'Calibração adaptativa', bytes: 1 },
  otimCombo:      { sub: 0x18, nome: 'Otimização de combinações', bytes: 1 },
  baixoConsumo:   { sub: 0x20, nome: 'Modo de baixo consumo', bytes: 1 },
  hibernacao:     { sub: 0x13, nome: 'Tempo de hibernação (s)', bytes: 2 },
};
export const HIBERNACAO_MIN = 30;   // proteção do app: 0 (nunca) ou ≥ 30 s (1 s faz o teclado dormir na hora)
export const MODO_COR = { FIXA: 0x00, ALEATORIA: 0x07 };
export const PASSO_MM = 0.005;
export const mmParaPassos = (mm) => Math.round(mm / PASSO_MM);
export const passosParaMm = (p) => Math.round(p * PASSO_MM * 1000) / 1000;
// SOCD (captura-B-E, marcas I2/I4/I6 + captura-50): byte de modo.
export const SOCD_MODOS = {
  0x01: 'Prioridade à última tecla apertada',
  0x03: 'Prioridade absoluta à 1ª tecla',
  0x04: 'Prioridade absoluta à 2ª tecla',
  0x00: 'Neutro (apertar as duas solta as duas)',
};
// Tipos de tecla avançada (byte p2 do comando 12/92), captura-B-E marcas D–I.
export const TIPOS_AVANCADA = { 0x01: 'TGL (alternar)', 0x02: 'MT (tocar/segurar)', 0x03: 'DKS', 0x04: 'SOCD', 0x05: 'MPT (3 profundidades)', 0x06: 'FIM (ao soltar)' };
export const DKS_MARCA = 0x0a;   // "aciona neste ponto" (0x00 = não aciona)
// Linhas do DKS em disparo contínuo, exatamente como o site grava (captura-F, marca Y1).
export const DKS_CONTINUO = {
  todo: [0x06, 0x04, 0x0c, 0x00],    // contínuo do primeiro ao último ponto
  fundo: [0x00, 0x0e, 0x00, 0x00],   // contínuo enquanto a tecla está no fundo
};
const DKS_LINHAS_OK = new Set([...Object.values(DKS_CONTINUO).map((m) => m.join(','))]);
const dksLinhaOk = (m) => Array.isArray(m) && m.length === 4 && (m.every((x) => x === 0 || x === DKS_MARCA) || DKS_LINHAS_OK.has(m.join(',')));
// Taxa de retorno (polling): todos os valores do site (captura-B-E Q1/Q2 e captura-F, marcas "P …").
export const POLLING = { 0x03: '125 Hz', 0x02: '250 Hz', 0x01: '500 Hz', 0x00: '1000 Hz', 0x06: '2000 Hz', 0x05: '4000 Hz', 0x04: '8000 Hz' };
export const PERFIS_A_BORDO = 3;

// Códigos de tecla especiais capturados (captura-B-E marcas J2–J7, K01–K16). [tipo, b1, b2, b3]
export const CODIGOS_ESPECIAIS = [
  // Multimídia (captura-B-E J2/J3 e captura-F marcas "V …")
  { n: 'Play/Pause', c: [0x02, 0x00, 0x00, 0xcd], g: 'Multimídia' },
  { n: 'Parar (Stop)', c: [0x02, 0x00, 0x00, 0xb7], g: 'Multimídia' },
  { n: 'Faixa anterior', c: [0x02, 0x00, 0x00, 0xb6], g: 'Multimídia' },
  { n: 'Próxima faixa', c: [0x02, 0x00, 0x00, 0xb5], g: 'Multimídia' },
  { n: 'Mudo', c: [0x02, 0x00, 0x00, 0xe2], g: 'Multimídia' },
  { n: 'Volume +', c: [0x02, 0x00, 0x00, 0xe9], g: 'Multimídia' },
  { n: 'Volume −', c: [0x02, 0x00, 0x00, 0xea], g: 'Multimídia' },
  { n: 'Player de mídia', c: [0x02, 0x00, 0x01, 0x83], g: 'Multimídia' },
  { n: 'Calculadora', c: [0x02, 0x00, 0x01, 0x92], g: 'Multimídia' },
  { n: 'Navegador', c: [0x02, 0x00, 0x02, 0x23], g: 'Multimídia' },
  { n: 'E-mail', c: [0x02, 0x00, 0x01, 0x8a], g: 'Multimídia' },
  { n: 'Meu computador', c: [0x02, 0x00, 0x01, 0x94], g: 'Multimídia' },
  { n: 'Favoritos', c: [0x02, 0x00, 0x02, 0x2a], g: 'Multimídia' },
  { n: 'Brilho da tela +', c: [0x02, 0x00, 0x00, 0x6f], g: 'Sistema' },
  { n: 'Brilho da tela −', c: [0x02, 0x00, 0x00, 0x70], g: 'Sistema' },
  // Mouse
  { n: 'Clique esquerdo do mouse', c: [0x01, 0x01, 0x01, 0x00], g: 'Mouse' },
  { n: 'Clique direito do mouse', c: [0x01, 0x02, 0x01, 0x00], g: 'Mouse' },
  { n: 'Clique do meio do mouse', c: [0x01, 0x03, 0x01, 0x00], g: 'Mouse' },
  { n: 'Mouse: voltar', c: [0x01, 0x04, 0x01, 0x00], g: 'Mouse' },
  { n: 'Mouse: avançar', c: [0x01, 0x05, 0x01, 0x00], g: 'Mouse' },
  // Atalhos do Windows (formato [00, modificadores, tecla, tecla])
  ...[
    ['Win + Tab (visão de tarefas)', 0x08, 0x2b, 0], ['Win + D (mostrar área de trabalho)', 0x08, 0, 0x07], ['Win + E (Explorador)', 0x08, 0x08, 0],
    ['Win + R (Executar)', 0x08, 0x15, 0], ['Win + S (Pesquisar)', 0x08, 0x16, 0], ['Win + L (bloquear o PC)', 0x08, 0, 0x0f],
    ['Win + I (Configurações)', 0x08, 0x0c, 0], ['Win + A (central de ações)', 0x08, 0x04, 0], ['Win + T (barra de tarefas)', 0x08, 0x17, 0],
    ['Win + K (conectar)', 0x08, 0x0e, 0], ['Win + B (bandeja)', 0x08, 0x05, 0], ['Win + G (Game Bar)', 0x08, 0x0a, 0],
    ['Win + U (acessibilidade)', 0x08, 0x18, 0], ['Win + X (menu Iniciar avançado)', 0x08, 0x1b, 0], ['Win + . (emojis)', 0x08, 0x37, 0],
    ['Win + = (lupa)', 0x08, 0x2e, 0], ['Ctrl + Win + Enter (Narrador)', 0x09, 0x58, 0], ['Ctrl + Shift + Esc (Gerenciador de Tarefas)', 0x03, 0x29, 0],
    ['Ctrl + Esc (menu Iniciar)', 0x01, 0, 0x29], ['Alt + Tab', 0x04, 0x2b, 0], ['Alt + F4 (fechar janela)', 0x04, 0x3d, 0], ['Alt + Esc', 0x04, 0x29, 0],
    ['Ctrl + = (zoom +)', 0x01, 0x2e, 0], ['Ctrl + − (zoom −)', 0x01, 0x2d, 0], ['Ctrl + Alt + Delete', 0x05, 0x4c, 0],
  ].map(([n, m, a, b]) => ({ n, c: [0x00, m, a, b], g: 'Atalhos' })),
  { n: 'Fn', c: [0x0d, 0x00, 0x00, 0x00], g: 'Teclas especiais' },
  { n: 'Fn1', c: [0x0d, 0x01, 0x00, 0x00], g: 'Teclas especiais' },
  ...['Efeito', 'Direção', 'Cor', 'Brilho', 'Velocidade'].flatMap((nome, g) =>
    ['alternar', '+', '−'].map((acao, a) => ({ n: `Luz: ${nome} ${acao}`, c: [0x08, g, a, 0x00], g: 'Iluminação' }))),
];
const ESPECIAIS_HEX = new Set(CODIGOS_ESPECIAIS.map((e) => e.c.join(',')));

// ---------- Leituras ----------
export const lerBateria   = () => ({ tipo: 'ler-bateria',   msg: mensagem(0x87, 0x00, 0x00) });
export const lerLuz       = () => ({ tipo: 'ler-luz',       msg: mensagem(0x84, 0x01, 0x00) });
export const lerAtuacao   = (k) => ({ tipo: 'ler-atuacao', msg: mensagem(0x93, 0, 0, u16(chave(k))) });
export const lerRapid     = (k) => ({ tipo: 'ler-rapid',   msg: mensagem(0x99, 0, 0, u16(chave(k))) });
export const lerTecla     = (camada, k) => ({ tipo: 'ler-tecla', msg: mensagem(0x83, camadaOk(camada), 0, u16(chave(k))) });
export const lerAvancadas = () => ({ tipo: 'ler-avancadas', msg: mensagem(0x92, 0, 0) });
export const lerAvancada  = (k) => ({ tipo: 'ler-avancadas', msg: mensagem(0x92, 0, 0, u16(chave(k))) });
export const lerPerfil    = () => ({ tipo: 'ler-perfil', msg: mensagem(0x90, 0, 0) });
/** Modelo do teclado ("UUID", como o site faz ao conectar): 82 01 + 6 bytes zerados (captura-01). */
export const lerModelo   = () => ({ tipo: 'ler-modelo', msg: mensagem(0x82, 0x01, 0, [0, 0, 0, 0, 0, 0]) });
export const lerPolling   = () => ({ tipo: 'ler-funcao', msg: mensagem(0x84, 0x17, 0) });
// Páginas: o K767 (81 teclas) usa até 12; teclados completos do site (até 108 teclas) chegam a 16.
const MAX_PAGINAS = 20;
/**
 * Leituras em bloco, como o site faz ao conectar (captura-01): várias teclas por página, na ordem do site.
 * Mesmo comando e mesma resposta por tecla das leituras de uma tecla só — só que repetida para cada tecla.
 * Teclas por página como o site: função 9 (83), acionamento 11 (93), Rapid Trigger 7 (99).
 */
const pagina = (teclas, max, pag, nPag, nome) => {
  exigir(teclas.length >= 1 && teclas.length <= max && inteiro(nPag, 1, MAX_PAGINAS) && inteiro(pag, 0, nPag - 1), `página de ${nome}`);
  return teclas.flatMap((k) => u16(chave(k)));
};
export const POR_PAGINA = { tecla: 9, atuacao: 11, rapid: 7 };
export const lerTeclasPagina = (camada, teclas, pag, nPag) => ({ tipo: 'ler-tecla', msg: mensagem(0x83, camadaOk(camada), 0, pagina(teclas, 9, pag, nPag, 'teclas'), { nPag, pag }) });
export const lerAtuacoes = (teclas, pag, nPag) => ({ tipo: 'ler-atuacao', msg: mensagem(0x93, 0, 0, pagina(teclas, 11, pag, nPag, 'acionamento'), { nPag, pag }) });
export const lerRapids = (teclas, pag, nPag) => ({ tipo: 'ler-rapid', msg: mensagem(0x99, 0, 0, pagina(teclas, 7, pag, nPag, 'Rapid Trigger'), { nPag, pag }) });
/** Leitura em bloco (como o site): até 7 teclas por página, nPag páginas. */
export function lerZonasMortas(teclas, pag, nPag) {
  exigir(teclas.length >= 1 && teclas.length <= 7 && inteiro(nPag, 1, MAX_PAGINAS) && inteiro(pag, 0, nPag - 1), 'página de zona morta');
  return { tipo: 'ler-zona-morta', msg: mensagem(0x96, 0, 0, teclas.flatMap((k) => u16(chave(k))), { nPag, pag }) };
}
/** Cores do Modo personalizado: até 11 teclas por página. */
export function lerCores(teclas, pag, nPag) {
  exigir(teclas.length >= 1 && teclas.length <= 11 && inteiro(nPag, 1, MAX_PAGINAS) && inteiro(pag, 0, nPag - 1), 'página de cores');
  return { tipo: 'ler-cores', msg: mensagem(0x86, 0, 0, teclas.flatMap((k) => u16(chave(k))), { nPag, pag }) };
}

// ---------- Mural (captura-A, marcas B0/B1): transmissão ao vivo, sem ACK ----------
// Pacote de 19 bytes: [08][total][índice][16+tam][dados até 13][00][(0xF6 − soma[0..17]) & 0xFF]
// Dados do quadro: grupos [R][G][B][n][n teclas...] cobrindo as teclas.
export const MURAL_DADOS_POR_PACOTE = 13;

/** grupos: [{ cor: [r,g,b], teclas: [k...] }, ...] (a ordem é preservada) → lista de pacotes de 19 bytes */
export function pacotesMural(grupos) {
  const dados = [];
  for (const { cor, teclas } of grupos) {
    exigir(cor.length === 3 && cor.every((c) => inteiro(c, 0, 255)), 'cor do mural');
    exigir(teclas.length >= 1 && teclas.length <= 81 && teclas.every((k) => inteiro(k, 0x01, 0x7f)), 'teclas do mural');
    dados.push(...cor, teclas.length, ...teclas);
  }
  const total = Math.ceil(dados.length / MURAL_DADOS_POR_PACOTE);
  exigir(total >= 1 && total <= 0x7f, 'quadro do mural grande demais');
  const pacotes = [];
  for (let i = 0; i < total; i++) {
    const parte = dados.slice(i * MURAL_DADOS_POR_PACOTE, (i + 1) * MURAL_DADOS_POR_PACOTE);
    const p = new Uint8Array(19);
    p[0] = 0x08; p[1] = total; p[2] = i; p[3] = 16 + parte.length; p.set(parte, 4);
    let s = 0; for (let j = 0; j < 18; j++) s += p[j];
    p[18] = (0xf6 - s) & 0xff;
    pacotes.push(p);
  }
  return pacotes;
}

// ---------- Mural pelo CABO (lido do site: updateRGB → encode(8, 1, grupos) + sendCommand, sem resposta) ----------
// Mesmos grupos [r,g,b,n,teclas…] do receptor, mas numa mensagem lógica 08 01 normal, em páginas de 56 bytes
// (63 − 6 de cabeçalho − 1 de soma). O site recusa quadros com mais de 255 bytes de dados.
export const MURAL_CABO_MAX_BYTES = 255;
const MURAL_CABO_POR_PAGINA = 56;
export function mensagensMuralCabo(grupos) {
  const dados = [];
  for (const { cor, teclas } of grupos) {
    exigir(cor.length === 3 && cor.every((c) => inteiro(c, 0, 255)), 'cor do mural');
    exigir(teclas.length >= 1 && teclas.length <= 81 && teclas.every((k) => inteiro(k, 0x01, 0x7f)), 'teclas do mural');
    dados.push(...cor, teclas.length, ...teclas);
  }
  exigir(dados.length >= 1 && dados.length <= MURAL_CABO_MAX_BYTES, `quadro do mural com ${dados.length} bytes (máx. ${MURAL_CABO_MAX_BYTES})`);
  const nPag = Math.ceil(dados.length / MURAL_CABO_POR_PAGINA);
  return Array.from({ length: nPag }, (_, pag) =>
    mensagem(0x08, 0x01, 0x00, dados.slice(pag * MURAL_CABO_POR_PAGINA, (pag + 1) * MURAL_CABO_POR_PAGINA), { nPag, pag }));
}
/** Junta cores parecidas (arredondando cada canal) até o quadro caber no limite do cabo. */
export function reduzirCoresMural(mapa) {
  const bytes = (m) => gruposPorCor(m).reduce((s, g) => s + 4 + g.teclas.length, 0);
  if (bytes(mapa) <= MURAL_CABO_MAX_BYTES) return mapa;
  for (const passo of [16, 32, 48, 64, 96, 128, 256]) {
    const q = (c) => Math.min(255, Math.round(c / passo) * passo);
    const m = Object.fromEntries(Object.entries(mapa).map(([k, c]) => [k, c.map(q)]));
    if (bytes(m) <= MURAL_CABO_MAX_BYTES) return m;
  }
  return Object.fromEntries(Object.keys(mapa).map((k) => [k, [0, 0, 0]]));
}

/** Agrupa um mapa { tecla: [r,g,b] } por cor (ordem: cores na ordem em que aparecem, teclas em ordem crescente). */
export function gruposPorCor(mapa) {
  const porCor = new Map();
  for (const k of Object.keys(mapa).map(Number).sort((a, b) => a - b)) {
    const c = mapa[k].join(',');
    if (!porCor.has(c)) porCor.set(c, { cor: mapa[k], teclas: [] });
    porCor.get(c).teclas.push(k);
  }
  return [...porCor.values()];
}

// Feedback visual (capturas 81 e 9x): ligar/manter a cada ~1 s; parar uma vez.
export const monitorManter = () => ({ tipo: 'monitor-manter', msg: mensagem(0x98, 0x00, 0x00) });
export const monitorParar  = () => ({ tipo: 'monitor-parar',  msg: mensagem(0x98, 0x02, 0x00) });
/** Mensagem espontânea do teclado durante o monitoramento? */
export const ehProfundidade = (m) => m[1] === 0x98 && m[2] === 0x01;

export const interpretar = {
  /** [tecla 16][profundidade 16, passos de 0,005 mm][bit 15 = acionada | leitura bruta do sensor] */
  profundidade: (r) => { const d = dadosDe(r); const s = ler16(d, 4); return { tecla: ler16(d, 0), passos: ler16(d, 2), acionada: (s & 0x8000) !== 0, sensor: s & 0x7fff }; },
  bateria: (r) => r[7],                                     // % (ex.: 0x5c = 92)
  carregando: (r) => (r[8] & 0x10) !== 0,                   // 2º byte: 0x10 carregando, 0x00 não
  luz: (r) => { const d = dadosDe(r); return { efeito: d[0], modoCor: d[1], r: d[2], g: d[3], b: d[4], brilho: d[5], velocidade: d[6] }; },
  atuacao: (r) => { const d = dadosDe(r); return { tecla: ler16(d, 0), passos: ler16(d, 2) }; },
  rapid: (r) => { const d = dadosDe(r); return { tecla: ler16(d, 0), ligado: d[2] === 1, pressionar: ler16(d, 3), soltar: ler16(d, 5) }; },
  tecla: (r) => { const d = dadosDe(r); return { tecla: ler16(d, 0), codigo: Array.from(d.subarray(2, 6)) }; },
  /** Respostas em página: a mesma resposta de uma tecla, repetida (5, 8 e 6 bytes por tecla) */
  atuacoes: (r) => emBlocos(r, 5).map((d) => ({ tecla: ler16(d, 0), passos: ler16(d, 2) })),
  rapids: (r) => emBlocos(r, 8).map((d) => ({ tecla: ler16(d, 0), ligado: d[2] === 1, pressionar: ler16(d, 3), soltar: ler16(d, 5) })),
  teclas: (r) => emBlocos(r, 6).map((d) => ({ tecla: ler16(d, 0), codigo: Array.from(d.subarray(2, 6)) })),
  avancadas: (r) => { const d = dadosDe(r); const l = []; for (let i = 0; i + 1 < d.length; i += 2) l.push(ler16(d, i)); return l; },
  /** resposta de 92 + tecla: tipo no byte 3 */
  avancada: (r) => {
    const tipo = r[3]; const d = dadosDe(r); const cod = (i) => Array.from(d.subarray(i, i + 4));
    const base = { tipo, nome: TIPOS_AVANCADA[tipo] ?? `tipo ${tipo}` };
    if (tipo === 0x04) return { ...base, teclas: [ler16(d, 1), ler16(d, 3)], modo: d[5] };
    const tecla = ler16(d, 0); const out = { ...base, teclas: [tecla] };
    if (tipo === 0x01) return { ...out, codigo: cod(2), ms: ler16(d, 6) };
    if (tipo === 0x02) return { ...out, segurar: cod(2), tocar: cod(6), ms: ler16(d, 10) };
    if (tipo === 0x06) return { ...out, codigo: cod(2) };
    if (tipo === 0x05) return { ...out, acoes: [0, 1, 2].map((i) => ({ codigo: cod(3 + 6 * i), passos: ler16(d, 7 + 6 * i) })) };
    if (tipo === 0x03) return { ...out, pontos: [0, 1, 2, 3].map((i) => ler16(d, 2 + 2 * i)),
      acoes: [0, 1, 2, 3].map((i) => ({ codigo: cod(10 + 8 * i), marcas: Array.from(d.subarray(14 + 8 * i, 18 + 8 * i)) })) };
    return out;
  },
  /** 8 bytes por tecla: tecla, superior, inferior, ligado */
  zonasMortas: (r) => { const d = dadosDe(r); const l = []; for (let i = 0; i + 7 < d.length; i += 8) l.push({ tecla: ler16(d, i), superior: ler16(d, i + 2), inferior: ler16(d, i + 4), ligado: ler16(d, i + 6) === 1 }); return l; },
  /** 5 bytes por tecla: tecla, R, G, B */
  cores: (r) => { const d = dadosDe(r); const l = []; for (let i = 0; i + 4 < d.length; i += 5) l.push({ tecla: ler16(d, i), cor: [d[i + 2], d[i + 3], d[i + 4]] }); return l; },
  perfil: (r) => r[7],          // 0 = perfil 1
  /** "UUID" do modelo: 6 bytes → '0x12000000001f' (K767-WL-M(PT)) */
  modelo: (r) => '0x' + Array.from(dadosDe(r).subarray(0, 6), (b) => b.toString(16).padStart(2, '0')).join(''),
  polling: (r) => r[7],
};

// ---------- Gravações (lista de permitidos) ----------
function chave(k) { exigir(inteiro(k, 0x01, 0x7f), `tecla ${k}`); return k; }
// Camadas: 0 = padrão, 1 = Fn, 2 = Fn1 (Fn1 capturada em captura-B-E, marcas J2–K16).
function camadaOk(c) { exigir(c === 0 || c === 1 || c === 2, `camada ${c}`); return c; }

/** Código de tecla permitido: tecla comum [0,mods,0,uso], macro [3,1,1,0] ou um dos especiais capturados. */
export function codigoPermitido(codigo) {
  if (!Array.isArray(codigo) || codigo.length !== 4 || !codigo.every((v) => inteiro(v, 0, 255))) return false;
  if (codigo.every((v) => v === 0xff)) return false;
  if (ESPECIAIS_HEX.has(codigo.join(','))) return true;
  // tecla comum ou combinação: [00, modificadores, tecla 1, tecla 2] (captura-F marcas "U …" e "W …")
  const usoOk = (u) => u === 0 || (u >= 0x04 && u <= 0x73);
  if (codigo[0] === 0x00) return usoOk(codigo[2]) && usoOk(codigo[3]);
  // macro: [03, modo, vezes, nº da macro] — modo 1 = N vezes, 2 = até apertar outra tecla, 4 = enquanto segura (captura-F Z4–Z7)
  if (codigo[0] === 0x03) return (codigo[1] === 1 ? codigo[2] >= 1 : (codigo[1] === 2 || codigo[1] === 4) && codigo[2] === 0) && codigo[3] <= 63;
  return false;
}
export const MACRO_MODOS = { 1: 'Repetir N vezes', 4: 'Repetir enquanto segura a tecla', 2: 'Repetir até apertar outra tecla' };
export const codigoMacro = (indice, modo = 1, vezes = 1) => [0x03, modo, modo === 1 ? vezes : 0, indice];
const codigo4 = (c, oque = 'código') => { exigir(codigoPermitido(c), `${oque} ${c}`); return c; };

// Gravação completa de luz (04 01): mesmo formato confirmado em Cor fixa, Moinho e Respiração
// (captura-B-E marcas L2–L5); o Modo personalizado guarda velocidade 0.
export function gravarLuz({ efeito, modoCor, r, g, b, brilho, velocidade }) {
  exigir(efeito in EFEITOS, `efeito ${efeito}`);
  exigir(modoCor === MODO_COR.FIXA || modoCor === MODO_COR.ALEATORIA, `modo de cor ${modoCor}`);
  for (const c of [r, g, b]) exigir(inteiro(c, 0, 255), 'cor');
  exigir(inteiro(brilho, 0, 20), 'brilho');
  exigir(inteiro(velocidade, 0, 4), 'velocidade');
  return { tipo: 'gravar-luz', msg: mensagem(0x04, 0x01, 0x00, [efeito, modoCor, r, g, b, brilho, velocidade]) };
}

export function gravarEfeito(efeito) {
  exigir(efeito in EFEITOS, `efeito ${efeito}`);
  return { tipo: 'gravar-efeito', msg: mensagem(0x04, 0x02, 0x00, [efeito]) };
}

export function gravarAtuacao(k, passos) {
  exigir(inteiro(passos, 20, 700), `atuação ${passos}`);           // 0,1 a 3,5 mm
  return { tipo: 'gravar-atuacao', msg: mensagem(0x13, 0, 0, [...u16(chave(k)), ...u16(passos), 0]) };
}

export function gravarRapid(k, ligado, pressionar, soltar) {
  exigir(inteiro(pressionar, 1, 700) && inteiro(soltar, 1, 700), 'sensibilidade');
  return { tipo: 'gravar-rapid', msg: mensagem(0x19, 0, 0, [...u16(chave(k)), ligado ? 1 : 0, ...u16(pressionar), ...u16(soltar), 0]) };
}

/** codigo = 4 bytes (ver codigoPermitido). Também aceita devolver a tecla ao código original lido do seu teclado. */
export function gravarTecla(camada, k, codigo) {
  const original = CAMADAS_ORIGINAIS[camadaOk(camada)]?.[chave(k)];
  const ehOriginal = original && Array.isArray(codigo) && codigo.join(',') === original.join(',');
  return { tipo: 'gravar-tecla', msg: mensagem(0x03, camada, 0, [...u16(k), ...(ehOriginal ? codigo : codigo4(codigo))]) };
}
export const codigoOriginal = (camada, k) => CAMADAS_ORIGINAIS[camada]?.[k];

export function gravarSocd(k1, k2, modo) {
  exigir(modo in SOCD_MODOS, `modo SOCD ${modo}`);
  exigir(k1 !== k2, 'SOCD precisa de duas teclas diferentes');
  return { tipo: 'gravar-socd', msg: mensagem(0x12, 0x00, 0x04, [0x02, ...u16(chave(k1)), ...u16(chave(k2)), modo]) };
}

// ---------- Teclas avançadas (comando 12, tipo em p2) — captura-B-E marcas D2–H2 ----------
const passosOk = (p) => { exigir(inteiro(p, 1, 700), `profundidade ${p}`); return u16(p); };
const msOk = (ms) => { exigir(inteiro(ms, 1, 5000), `tempo ${ms} ms`); return u16(ms); };
/** MPT: 3 ações, cada uma em uma profundidade. */
export function gravarMpt(k, acoes) {
  exigir(Array.isArray(acoes) && acoes.length === 3, 'MPT precisa de 3 ações');
  return { tipo: 'gravar-avancada', msg: mensagem(0x12, 0, 0x05, [...u16(chave(k)), 3, ...acoes.flatMap((a) => [...codigo4(a.codigo), ...passosOk(a.passos)])]) };
}
/** MT: segurar → uma tecla, tocar → outra; ms = tempo para contar como "segurar". */
export function gravarMt(k, segurar, tocar, ms) {
  return { tipo: 'gravar-avancada', msg: mensagem(0x12, 0, 0x02, [...u16(chave(k)), ...codigo4(segurar), ...codigo4(tocar), ...msOk(ms)]) };
}
/** TGL: um toque liga/desliga o disparo contínuo da tecla escolhida. */
export function gravarTgl(k, codigo, ms) {
  return { tipo: 'gravar-avancada', msg: mensagem(0x12, 0, 0x01, [...u16(chave(k)), ...codigo4(codigo), ...msOk(ms)]) };
}
/** FIM: aciona a tecla escolhida ao soltar. */
export function gravarFim(k, codigo) {
  return { tipo: 'gravar-avancada', msg: mensagem(0x12, 0, 0x06, [...u16(chave(k)), ...codigo4(codigo)]) };
}
/** DKS: 4 pontos (2 ao apertar, 2 ao soltar) e até 4 ações; marcas[i] = 0x0a aciona no ponto i, 0x00 não. */
export function gravarDks(k, pontos, acoes) {
  exigir(Array.isArray(pontos) && pontos.length === 4, 'DKS precisa de 4 pontos');
  exigir(Array.isArray(acoes) && acoes.length === 4, 'DKS tem 4 linhas de ação');
  const corpo = [...u16(chave(k)), ...pontos.flatMap(passosOk)];
  for (const a of acoes) {
    exigir(dksLinhaOk(a.marcas), 'marcas do DKS');
    corpo.push(...(a.codigo ? codigo4(a.codigo) : [0, 0, 0, 0]), ...a.marcas);
  }
  return { tipo: 'gravar-avancada', msg: mensagem(0x12, 0, 0x03, corpo) };
}

// ---------- Zona morta (comando 16) — captura-B-E marcas N2–N6 ----------
export function gravarZonaMorta(k, superior, inferior, ligado) {
  exigir(inteiro(superior, 0, 100) && inteiro(inferior, 0, 100), 'zona morta (0 a 0,5 mm)');
  return { tipo: 'gravar-zona-morta', msg: mensagem(0x16, 0, 0, [...u16(chave(k)), ...u16(superior), ...u16(inferior), 0, ligado ? 1 : 0]) };
}

// ---------- Cores do Modo personalizado (comando 06) — captura-B-E marcas L8–L10 ----------
/** lista: [{ tecla, cor: [r,g,b] }] (até 11 por página) */
export function gravarCores(lista, pag = 0, nPag = 1) {
  exigir(Array.isArray(lista) && lista.length >= 1 && lista.length <= 11 && inteiro(nPag, 1, MAX_PAGINAS) && inteiro(pag, 0, nPag - 1), 'página de cores');
  const dados = lista.flatMap(({ tecla, cor }) => {
    exigir(cor.length === 3 && cor.every((c) => inteiro(c, 0, 255)), 'cor');
    return [...u16(chave(tecla)), ...cor];
  });
  return { tipo: 'gravar-cores', msg: mensagem(0x06, 0, 0, dados, { nPag, pag }) };
}

// ---------- Perfil a bordo (comando 10) e taxa de retorno (04 17) — marcas P1/P2, Q1/Q2 ----------
export function gravarPerfil(i) {
  exigir(inteiro(i, 0, PERFIS_A_BORDO - 1), `perfil ${i}`);
  return { tipo: 'gravar-perfil', msg: mensagem(0x10, 0, 0, [i]) };
}
export function gravarPolling(v) {
  exigir(v in POLLING, `taxa de retorno ${v}`);
  return { tipo: 'gravar-polling', msg: mensagem(0x04, 0x17, 0, [v]) };
}

export function lerFuncao(chaveF) {
  const f = FUNCOES[chaveF]; exigir(f, `função ${chaveF}`);
  return { tipo: 'ler-funcao', msg: mensagem(0x84, f.sub, 0x00) };
}
export function gravarFuncao(chaveF, valor) {
  const f = FUNCOES[chaveF]; exigir(f, `função ${chaveF}`);
  if (f.bytes === 1) { exigir(valor === 0 || valor === 1, `${f.nome} = ${valor}`); return { tipo: 'gravar-funcao', msg: mensagem(0x04, f.sub, 0x00, [valor]) }; }
  exigir(valor === 0 || inteiro(valor, HIBERNACAO_MIN, 65535), `${f.nome} = ${valor} (use 0 ou ≥ ${HIBERNACAO_MIN})`);
  return { tipo: 'gravar-funcao', msg: mensagem(0x04, f.sub, 0x00, u16(valor)) };
}
export const interpretarFuncao = (chaveF, r) => (FUNCOES[chaveF].bytes === 1 ? r[7] : ler16(r, 7));

export const apagarAvancada = (k) => ({ tipo: 'apagar-avancada', msg: mensagem(0x12, 0, 0, u16(chave(k))) });

// Macros (captura-71 e captura-F Z1/Z2/Z9): a área inteira é regravada a cada mudança.
// Área = tabela [deslocamento LE, tamanho LE] por macro + corpos; corpo = [tam. do nome][nome][ações…];
// ação = [marca, atraso16, uso]: marca 0x80 = soltar, 0x10 = tecla modificadora (uso E0–E7).
// Até 56 bytes por mensagem; áreas maiores vão em várias páginas (nPag/pag).
const corpoMacro = ({ nome, acoes }) => {
  exigir(typeof nome === 'string' && /^[\x20-\x7e]{1,32}$/.test(nome), 'nome da macro (1–32 letras simples)');
  exigir(Array.isArray(acoes) && acoes.length >= 1 && acoes.length <= 200, 'número de ações');
  const c = [nome.length, ...Array.from(nome, (x) => x.charCodeAt(0))];
  for (const a of acoes) {
    const mod = a.uso >= 0xe0 && a.uso <= 0xe7;
    exigir(mod || inteiro(a.uso, 0x04, 0x73), `tecla da macro ${a.uso}`);
    exigir(inteiro(a.atrasoMs, 1, 65535), 'atraso');
    c.push((a.soltar ? 0x80 : 0) | (mod ? 0x10 : 0), ...u16(a.atrasoMs), a.uso);
  }
  return c;
};
/** Lista de macros → lista de comandos (uma mensagem por página). Lista vazia = apagar todas. */
export function gravarMacros(macros) {
  if (!macros.length) return [apagarMacros()];
  const corpos = macros.map(corpoMacro);
  const tabela = []; let pos = 4 * corpos.length;
  for (const c of corpos) { tabela.push(pos & 0xff, pos >> 8, c.length & 0xff, c.length >> 8); pos += c.length; }
  const area = [...tabela, ...corpos.flat()];
  exigir(area.length <= 4096, 'macros grandes demais (máx. 4096 bytes)');
  const nPag = Math.ceil(area.length / 56);
  exigir(nPag <= 0x7f, 'macros grandes demais');
  return Array.from({ length: nPag }, (_, i) => ({ tipo: 'gravar-macro', msg: mensagem(0x05, 0, 0, area.slice(i * 56, i * 56 + 56), { nPag, pag: i }) }));
}
/** Compatível com a versão anterior: uma macro. */
export function gravarMacro(nome, acoes) {
  const cmds = gravarMacros([{ nome, acoes }]);
  exigir(cmds.length === 1, 'macro grande demais para uma mensagem');
  return cmds[0];
}
export const apagarMacros = () => ({ tipo: 'apagar-macros', msg: mensagem(0x05, 0, 0) });
