// Modos: um clique ajusta teclado (K767) e fone (H510) para cada situação.
// Os modos são DADOS (JSON) — os 5 prontos e os criados pela pessoa ("Meus modos") têm o mesmo formato.
// Puro e testável: `planejarTeclado` só monta comandos com os construtores de k767.mjs (que validam
// os limites) e devolve apenas o que muda em relação ao que foi lido do teclado.
// Por que cada valor: ver docs/MODOS.md.

import * as K from '../protocolo/k767.mjs';
import { TECLAS } from '../teclado/teclas.mjs';
import { paginas } from '../teclado/camadas.mjs';
import { PREDEFINICOES, LIMITE_DB } from '../headset/eq.mjs';

const mm = K.mmParaPassos;

// Grupos de teclas (índices de teclado/teclas.mjs)
export const GRUPOS = {
  movimento: [0x1e, 0x2b, 0x2c, 0x2d],                          // W A S D
  acao: [0x46, 0x43, 0x37],                                     // Espaço, L-Ctrl, L-Shift
  armas: [0x0f, 0x10, 0x11, 0x12, 0x13,                          // 1–5
    0x1d, 0x1f, 0x20, 0x2e, 0x2f, 0x3a, 0x39, 0x38, 0x3c, 0x1c], // Q E R F G C X Z B Tab
};
export const NOMES_GRUPOS = { movimento: 'WASD', acao: 'Espaço, Ctrl, Shift', armas: '1–5, Q E R F G C X Z B Tab', resto: 'Demais teclas' };
const FN = 0x48;   // Fn não tem sensor configurável como as outras (não é remapeável)

// Tecla Home como indicador do microfone (verde = ativo, vermelho = mudo), por cima das cores do modo
export const TECLA_MIC = 0x64;
export const CORES_MIC = { ativo: [0, 255, 0], mudo: [255, 0, 0] };

export const POLLING_HZ = { 1000: 0x00, 2000: 0x06, 4000: 0x05, 8000: 0x04 };
export const HIBERNACAO_S = 600;   // todos os modos: dorme após 10 min parado

const VERMELHO = [255, 0, 0], LARANJA = [255, 110, 0], BRANCO_FRACO = [60, 60, 60];
const AMARELO_CYBER = [252, 238, 10], CIANO = [0, 240, 255], ROXO = [128, 0, 255], AMBAR = [255, 120, 0];
const tudo = (cfg) => ({ movimento: cfg, acao: cfg, armas: cfg, resto: cfg });
const umaCor = (c) => tudo(c);

/**
 * Formato de um modo (JSON):
 *  grupos: { movimento|acao|armas|resto: { atuacao (mm), rapid: null | [pressionar, soltar] (mm), zona: null | [superior, inferior] (mm) } }
 *  luz: { tipo: 'cores', brilho, cores: { grupo: [r,g,b] } }                 — Modo personalizado (0x13), cor por grupo
 *     | { tipo: 'efeito', efeito, aleatoria, cor: [r,g,b], brilho, velocidade } — efeito animado do teclado
 *  mural?: 'musica-espectro' | …    (luz transmitida pelo app; ex.: no ritmo da música)
 *  polling: 1000 | 2000 | 4000 | 8000
 *  funcoes: { bloqueioWin: 0|1, baixoConsumo: 0|1 }
 *  fone: { eq: nome em PREDEFINICOES | ganhos: [10 valores em dB], micMudo: bool, espacial: true | false | null }
 *  micNaLuz?: false  (a Home NÃO mostra a cor do microfone neste modo; padrão: mostra)
 */
export const MODOS = [
  {
    id: 'cs2', nome: 'CS2 (FPS)', icone: '🎯',
    resumo: 'WASD em 0,3 mm com Rapid Trigger 0,05; números e utilitários em 1 mm; 8000 Hz; Win bloqueado; EQ de passos. Sem SOCD (proibido nos servidores da Valve).',
    grupos: {
      movimento: { atuacao: 0.30, rapid: [0.05, 0.05], zona: [0.05, 0.05] },
      acao: { atuacao: 0.50, rapid: [0.10, 0.10], zona: null },
      armas: { atuacao: 1.0, rapid: null, zona: null },
      resto: { atuacao: 1.5, rapid: null, zona: null },
    },
    polling: 8000, funcoes: { bloqueioWin: 1, baixoConsumo: 0 },
    luz: { tipo: 'cores', brilho: 10, cores: { movimento: VERMELHO, acao: VERMELHO, armas: LARANJA, resto: BRANCO_FRACO } },
    fone: { eq: 'CS2 (passos)', micMudo: false, espacial: false },
  },
  {
    id: 'imersivo', nome: 'Imersivo', icone: '🌆',
    resumo: 'Para história e mundo aberto (Cyberpunk…): WASD em 0,8 mm com Rapid Trigger suave, resto em 1,2 mm; luz amarela e ciano; EQ de cinema; som espacial ligado.',
    grupos: {
      movimento: { atuacao: 0.8, rapid: [0.15, 0.15], zona: null },
      acao: { atuacao: 1.0, rapid: null, zona: null },
      armas: { atuacao: 1.2, rapid: null, zona: null },
      resto: { atuacao: 1.2, rapid: null, zona: null },
    },
    polling: 1000, funcoes: { bloqueioWin: 1, baixoConsumo: 0 },
    luz: { tipo: 'cores', brilho: 14, cores: { movimento: CIANO, acao: AMARELO_CYBER, armas: AMARELO_CYBER, resto: AMARELO_CYBER } },
    fone: { eq: 'Imersivo', micMudo: false, espacial: true },
  },
  {
    id: 'padrao', nome: 'Padrão', icone: '⌨️',
    resumo: 'Uso do dia a dia: todas as teclas em 1,2 mm, sem Rapid Trigger; Win liberado; roxo; EQ plano.',
    grupos: tudo({ atuacao: 1.2, rapid: null, zona: null }),
    polling: 1000, funcoes: { bloqueioWin: 0, baixoConsumo: 0 },
    luz: { tipo: 'cores', brilho: 12, cores: umaCor(ROXO) },   // cor por tecla (igual em todas) para a Home poder mostrar o mic
    fone: { eq: 'Plano', micMudo: false, espacial: null },
  },
  {
    id: 'filmes', nome: 'Filmes', icone: '🎬',
    resumo: 'Luz âmbar bem fraca (não incomoda no escuro); teclas em 1,5 mm contra toques sem querer; economia de energia; EQ de filmes; som espacial ligado.',
    grupos: tudo({ atuacao: 1.5, rapid: null, zona: null }),
    polling: 1000, funcoes: { bloqueioWin: 0, baixoConsumo: 1 },
    luz: { tipo: 'cores', brilho: 3, cores: umaCor(AMBAR) }, micNaLuz: false,   // Home sem a cor do mic (luz discreta)
    fone: { eq: 'Filmes', micMudo: false, espacial: true },
  },
  {
    id: 'musica', nome: 'Música', icone: '🎵',
    resumo: 'Luz reagindo ao som (Mural "espectro", pelo cabo ou pelo receptor, com o app aberto); EQ de música.',
    grupos: tudo({ atuacao: 1.2, rapid: null, zona: null }),
    polling: 1000, funcoes: { bloqueioWin: 0, baixoConsumo: 0 },
    luz: { tipo: 'efeito', efeito: 0x0d, aleatoria: true, cor: [255, 255, 255], brilho: 14, velocidade: 2 },
    mural: 'musica-espectro', micNaLuz: false,   // Home segue a música, sem a cor do mic
    fone: { eq: 'Música', micMudo: false, espacial: false },
  },
];
export const IDS_PRONTOS = new Set(MODOS.map((m) => m.id));
export const porId = Object.fromEntries(MODOS.map((m) => [m.id, m]));

export function grupoDe(k) {
  for (const [g, ks] of Object.entries(GRUPOS)) if (ks.includes(k)) return g;
  return 'resto';
}

/** Valor desejado (em passos) de uma tecla num modo. */
export function alvoDaTecla(modo, k) {
  const t = modo.grupos[grupoDe(k)];
  return {
    atuacao: mm(t.atuacao),
    rapid: t.rapid ? { pressionar: mm(t.rapid[0]), soltar: mm(t.rapid[1]) } : null,
    zona: t.zona ? { superior: mm(t.zona[0]), inferior: mm(t.zona[1]) } : null,
  };
}

/**
 * Cor de cada tecla no Modo personalizado (ou null se o modo usa um efeito animado).
 * indicador: null | 'ativo' | 'mudo' — pinta a tecla Home com a cor do microfone.
 */
export function coresDoModo(modo, indicador = null) {
  if (modo.luz.tipo !== 'cores') return null;
  const cores = Object.fromEntries(TECLAS.map((t) => [t.k, [...modo.luz.cores[grupoDe(t.k)]]]));
  if (indicador && modo.micNaLuz !== false) cores[TECLA_MIC] = [...CORES_MIC[indicador]];
  return cores;
}

/** Comandos para gravar um mapa de cores no teclado: SEMPRE o teclado inteiro em 8 páginas (o cabo só aplica assim). */
export function comandosCores(cores) {
  const pags = paginas(11);
  return pags.map((ks, i) => {
    const parte = ks.map((k) => ({ tecla: k, cor: cores[k] ?? [0, 0, 0] }));
    return { cmd: K.gravarCores(parte, i, pags.length), parte };
  });
}

/** Ganhos do EQ de um modo (nome de predefinição ou lista própria). */
export function ganhosDoModo(modo) {
  return modo.fone.ganhos ? [...modo.fone.ganhos] : [...(PREDEFINICOES[modo.fone.eq] ?? PREDEFINICOES['Plano'])];
}

const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Comandos para deixar o teclado no modo, só os que mudam algo.
 * estado: { teclas: {k: {atuacao, rapid:{ligado,pressionar,soltar}, zona:{superior,inferior,ligado}}}, funcoes, polling, luz, cores }
 * opcoes.indicador: null | 'ativo' | 'mudo' (cor do microfone na Home)
 * Devolve [{ cmd, etapa, depois(estado) }] — `depois` atualiza o estado local quando o envio der certo.
 */
export function planejarTeclado(modo, estado, { indicador = null } = {}) {
  const passos = [];
  const add = (etapa, cmd, depois) => passos.push({ etapa, cmd, depois });

  // 1) Teclas: atuação, Rapid Trigger, zona morta
  for (const t of TECLAS) {
    const k = t.k, atual = estado.teclas?.[k];
    if (k === FN || !atual) continue;
    const alvo = alvoDaTecla(modo, k);
    if (atual.atuacao !== alvo.atuacao) {
      add('teclas', K.gravarAtuacao(k, alvo.atuacao), (e) => { e.teclas[k].atuacao = alvo.atuacao; });
    }
    const r = atual.rapid ?? { ligado: false, pressionar: 10, soltar: 10 };
    const rAlvo = alvo.rapid
      ? { ligado: true, pressionar: alvo.rapid.pressionar, soltar: alvo.rapid.soltar }
      : { ligado: false, pressionar: Math.max(1, r.pressionar || 10), soltar: Math.max(1, r.soltar || 10) };   // desliga sem perder a sensibilidade
    if (alvo.rapid ? !igual({ ligado: !!r.ligado, pressionar: r.pressionar, soltar: r.soltar }, rAlvo) : r.ligado) {
      add('teclas', K.gravarRapid(k, rAlvo.ligado, rAlvo.pressionar, rAlvo.soltar), (e) => { e.teclas[k].rapid = { ...rAlvo }; });
    }
    const z = atual.zona;
    if (z) {
      const zAlvo = alvo.zona ? { superior: alvo.zona.superior, inferior: alvo.zona.inferior, ligado: true }
        : { superior: z.superior, inferior: z.inferior, ligado: false };
      if (alvo.zona ? !igual({ superior: z.superior, inferior: z.inferior, ligado: !!z.ligado }, zAlvo) : z.ligado) {
        add('teclas', K.gravarZonaMorta(k, zAlvo.superior, zAlvo.inferior, zAlvo.ligado), (e) => { e.teclas[k].zona = { ...zAlvo }; });
      }
    }
  }

  // 2) Funções básicas
  for (const [f, v] of Object.entries({ ...modo.funcoes, hibernacao: HIBERNACAO_S })) {
    if (estado.funcoes?.[f] !== v) add('funcoes', K.gravarFuncao(f, v), (e) => { e.funcoes[f] = v; });
  }

  // 3) Cores por tecla (antes de trocar para o Modo personalizado, para ele já aparecer certo).
  // Como o site em setCustomMainLight: o teclado INTEIRO numa mensagem de 8 páginas. Páginas soltas (nPag=1)
  // o teclado confirma mas NÃO aplica pelo cabo (visto em 01/12).
  const cores = coresDoModo(modo, indicador);
  if (cores && Object.entries(cores).some(([k, cor]) => !igual(estado.cores?.[k] ?? null, cor))) {
    for (const { cmd, parte } of comandosCores(cores)) {
      add('luz', cmd, (e) => { e.cores ??= {}; for (const x of parte) e.cores[x.tecla] = x.cor; });
    }
  }

  // 4) Iluminação: efeito + cor/brilho/velocidade (mantém o que o modo não define)
  const luzAtual = estado.luz ?? {};
  const L = modo.luz;
  const [r, g, b] = L.tipo === 'efeito' ? L.cor : [luzAtual.r ?? 255, luzAtual.g ?? 255, luzAtual.b ?? 255];
  const luz = {
    efeito: L.tipo === 'cores' ? 0x13 : L.efeito,
    modoCor: L.tipo === 'efeito' ? (L.aleatoria ? K.MODO_COR.ALEATORIA : K.MODO_COR.FIXA) : (luzAtual.modoCor ?? K.MODO_COR.FIXA),
    r, g, b,
    brilho: L.brilho,
    velocidade: L.tipo === 'efeito' ? L.velocidade : (luzAtual.velocidade ?? 1),
  };
  // Como o site (e aplicarLuz): troca de efeito vai em 04 02; cor/brilho/velocidade em 04 01.
  if (luzAtual.efeito !== luz.efeito) add('luz', K.gravarEfeito(luz.efeito), (e) => { e.luz = { ...(e.luz ?? {}), efeito: luz.efeito }; });
  if (['modoCor', 'r', 'g', 'b', 'brilho', 'velocidade'].some((c) => luzAtual[c] !== luz[c])) {
    add('luz', K.gravarLuz(luz), (e) => { e.luz = { ...luz }; });
  }

  // 5) Taxa de retorno por ÚLTIMO: ao mudar, o teclado se reconecta no USB (visto em 01/12 pelo cabo).
  const pol = POLLING_HZ[modo.polling];
  if (pol == null) throw new Error(`taxa de retorno ${modo.polling} Hz`);
  if (estado.polling !== pol) add('polling', K.gravarPolling(pol), (e) => { e.polling = pol; });

  return passos;
}

// ---------- Meus modos: conferência do que vem do formulário/arquivo ----------
const cor3 = (c) => Array.isArray(c) && c.length === 3 && c.every((v) => Number.isInteger(v) && v >= 0 && v <= 255);
const par = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v));

/** Confere um modo (do formulário ou de modos-meus.json). Devolve uma cópia limpa ou lança erro em português. */
export function validarModo(m) {
  const erro = (t) => { throw new Error(`Modo inválido: ${t}`); };
  if (!m || typeof m !== 'object') erro('vazio');
  if (!/^[a-z0-9-]{1,20}$/.test(m.id ?? '')) erro('identificador');
  const nome = String(m.nome ?? '').trim().slice(0, 30);
  if (!nome) erro('falta o nome');
  const grupos = {};
  for (const g of ['movimento', 'acao', 'armas', 'resto']) {
    const t = m.grupos?.[g]; if (!t) erro(`grupo ${g}`);
    grupos[g] = { atuacao: Number(t.atuacao), rapid: t.rapid ? t.rapid.map(Number) : null, zona: t.zona ? t.zona.map(Number) : null };
    if (t.rapid && !par(grupos[g].rapid)) erro(`Rapid Trigger de ${g}`);
    if (t.zona && !par(grupos[g].zona)) erro(`zona morta de ${g}`);
  }
  const L = m.luz ?? {};
  let luz;
  if (L.tipo === 'cores') {
    const cores = {};
    for (const g of ['movimento', 'acao', 'armas', 'resto']) { if (!cor3(L.cores?.[g])) erro(`cor de ${g}`); cores[g] = [...L.cores[g]]; }
    luz = { tipo: 'cores', brilho: Number(L.brilho), cores };
  } else if (L.tipo === 'efeito') {
    if (!(L.efeito in K.EFEITOS) || L.efeito === 0x13) erro('efeito de luz');
    if (!cor3(L.cor)) erro('cor do efeito');
    luz = { tipo: 'efeito', efeito: L.efeito, aleatoria: !!L.aleatoria, cor: [...L.cor], brilho: Number(L.brilho), velocidade: Number(L.velocidade ?? 1) };
  } else erro('tipo de luz');
  const fone = { micMudo: !!m.fone?.micMudo, espacial: m.fone?.espacial == null ? null : !!m.fone.espacial };
  if (Array.isArray(m.fone?.ganhos)) {
    if (m.fone.ganhos.length !== 10 || !m.fone.ganhos.every((x) => Number.isFinite(x) && Math.abs(x) <= LIMITE_DB)) erro('equalizador');
    fone.ganhos = m.fone.ganhos.map(Number);
  } else if (m.fone?.eq in PREDEFINICOES) fone.eq = m.fone.eq;
  else erro('equalizador');
  if (!(m.polling in POLLING_HZ)) erro('taxa de retorno');
  const funcoes = { bloqueioWin: m.funcoes?.bloqueioWin ? 1 : 0, baixoConsumo: m.funcoes?.baixoConsumo ? 1 : 0 };
  const limpo = {
    id: m.id, nome, icone: String(m.icone ?? '⭐').slice(0, 4), resumo: String(m.resumo ?? '').slice(0, 200),
    grupos, polling: Number(m.polling), funcoes, luz, fone, ...(m.micNaLuz === false ? { micNaLuz: false } : {}),
    ...(m.mural === 'musica-espectro' || m.mural === 'musica-pulso' || m.mural === 'musica-ondas' ? { mural: m.mural } : {}),
  };
  // Todos os limites do teclado são conferidos pelos próprios construtores K.* (ex.: atuação 0,1–3,5 mm)
  const teste = { teclas: Object.fromEntries(TECLAS.map((t) => [t.k, { atuacao: 1, rapid: { ligado: false, pressionar: 1, soltar: 1 }, zona: { superior: 1, inferior: 1, ligado: true } }])), funcoes: {}, polling: -1, luz: {}, cores: {} };
  try { planejarTeclado(limpo, teste, { indicador: 'mudo' }); } catch (e) { erro(e.message.replace(/^Bloqueado pela lista de permitidos: /, '')); }
  return limpo;
}

/** Cópia de um modo para virar base de um modo novo. */
export function copiarModo(m, id, nome) {
  return validarModo({ ...JSON.parse(JSON.stringify(m)), id, nome, resumo: '' });
}
