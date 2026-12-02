// Modos prontos: um clique ajusta teclado (K767) e fone (H510) para cada situação.
// Puro e testável: `planejarTeclado` só monta comandos com os construtores de k767.mjs (que validam
// os limites) e devolve apenas o que muda em relação ao que foi lido do teclado.
// Por que cada valor: ver docs/MODOS.md.

import * as K from '../protocolo/k767.mjs';
import { TECLAS } from '../teclado/teclas.mjs';
import { paginas } from '../teclado/camadas.mjs';

const mm = K.mmParaPassos;

// Grupos de teclas (índices de teclado/teclas.mjs)
export const GRUPOS = {
  movimento: [0x1e, 0x2b, 0x2c, 0x2d],                          // W A S D
  acao: [0x46, 0x43, 0x37],                                     // Espaço, L-Ctrl, L-Shift
  armas: [0x0f, 0x10, 0x11, 0x12, 0x13,                          // 1–5
    0x1d, 0x1f, 0x20, 0x2e, 0x2f, 0x3a, 0x39, 0x38, 0x3c, 0x1c], // Q E R F G C X Z B Tab
};
const FN = 0x48;   // Fn não tem sensor configurável como as outras (não é remapeável)

const POLLING_HZ = { 1000: 0x00, 2000: 0x06, 4000: 0x05, 8000: 0x04 };

const VERMELHO = [255, 0, 0], LARANJA = [255, 110, 0], BRANCO_FRACO = [60, 60, 60];
const AMARELO_CYBER = [252, 238, 10], CIANO = [0, 240, 255];

/**
 * teclas: (grupo) → { atuacao (mm), rapid: null | [pressionar, soltar] (mm), zona: null | [superior, inferior] (mm) }
 * luz: { efeito, modoCor?, cor?, brilho, velocidade?, cores?: (grupo) → [r,g,b] }   (cores só no Modo personalizado 0x13)
 * fone: { eq: nome em PREDEFINICOES, micMudo, espacial: true | false | null (tanto faz) }
 */
export const MODOS = [
  {
    id: 'cs2', nome: 'CS2 (FPS)', icone: '🎯',
    resumo: 'WASD em 0,3 mm com Rapid Trigger 0,05; números e utilitários em 1 mm; 8000 Hz; Win bloqueado; EQ de passos. Sem SOCD (proibido nos servidores da Valve).',
    teclas: (g) => ({
      movimento: { atuacao: 0.30, rapid: [0.05, 0.05], zona: [0.05, 0.05] },
      acao: { atuacao: 0.50, rapid: [0.10, 0.10], zona: null },
      armas: { atuacao: 1.0, rapid: null, zona: null },
    }[g] ?? { atuacao: 1.5, rapid: null, zona: null }),
    polling: 8000, funcoes: { bloqueioWin: 1, baixoConsumo: 0 },
    luz: { efeito: 0x13, brilho: 10, cores: (g) => ({ movimento: VERMELHO, acao: VERMELHO, armas: LARANJA }[g] ?? BRANCO_FRACO) },
    fone: { eq: 'CS2 (passos)', micMudo: false, espacial: false },
  },
  {
    id: 'imersivo', nome: 'Imersivo', icone: '🌆',
    resumo: 'Para história e mundo aberto (Cyberpunk…): WASD em 0,8 mm com Rapid Trigger suave, resto em 1,2 mm; luz amarela e ciano; EQ de cinema; som espacial ligado.',
    teclas: (g) => ({
      movimento: { atuacao: 0.8, rapid: [0.15, 0.15], zona: null },
      acao: { atuacao: 1.0, rapid: null, zona: null },
    }[g] ?? { atuacao: 1.2, rapid: null, zona: null }),
    polling: 1000, funcoes: { bloqueioWin: 1, baixoConsumo: 0 },
    luz: { efeito: 0x13, brilho: 14, cores: (g) => (g === 'movimento' ? CIANO : AMARELO_CYBER) },
    fone: { eq: 'Imersivo', micMudo: true, espacial: true },
  },
  {
    id: 'padrao', nome: 'Padrão', icone: '⌨️',
    resumo: 'Uso do dia a dia: todas as teclas em 1,2 mm, sem Rapid Trigger; Win liberado; roxo fixo; EQ plano.',
    teclas: () => ({ atuacao: 1.2, rapid: null, zona: null }),
    polling: 1000, funcoes: { bloqueioWin: 0, baixoConsumo: 0 },
    luz: { efeito: 0x01, modoCor: K.MODO_COR.FIXA, cor: [128, 0, 255], brilho: 12, velocidade: 1 },
    fone: { eq: 'Plano', micMudo: false, espacial: null },
  },
  {
    id: 'filmes', nome: 'Filmes', icone: '🎬',
    resumo: 'Luz âmbar bem fraca (não incomoda no escuro); teclas em 1,5 mm contra toques sem querer; economia de energia; EQ de filmes; som espacial ligado; mic mudo.',
    teclas: () => ({ atuacao: 1.5, rapid: null, zona: null }),
    polling: 1000, funcoes: { bloqueioWin: 0, baixoConsumo: 1 },
    luz: { efeito: 0x01, modoCor: K.MODO_COR.FIXA, cor: [255, 120, 0], brilho: 3, velocidade: 1 },
    fone: { eq: 'Filmes', micMudo: true, espacial: true },
  },
  {
    id: 'musica', nome: 'Música', icone: '🎵',
    resumo: 'Luz reagindo ao som (Mural "espectro", pelo receptor com o app aberto; pelo cabo, onda colorida); EQ de música; mic mudo.',
    teclas: () => ({ atuacao: 1.2, rapid: null, zona: null }),
    polling: 1000, funcoes: { bloqueioWin: 0, baixoConsumo: 0 },
    luz: { efeito: 0x0d, modoCor: K.MODO_COR.ALEATORIA, cor: [255, 255, 255], brilho: 14, velocidade: 2 },
    mural: 'musica-espectro',
    fone: { eq: 'Música', micMudo: true, espacial: false },
  },
];
export const porId = Object.fromEntries(MODOS.map((m) => [m.id, m]));

export function grupoDe(k) {
  for (const [g, ks] of Object.entries(GRUPOS)) if (ks.includes(k)) return g;
  return 'resto';
}

/** Valor desejado (em passos) de uma tecla num modo. */
export function alvoDaTecla(modo, k) {
  const t = modo.teclas(grupoDe(k));
  return {
    atuacao: mm(t.atuacao),
    rapid: t.rapid ? { pressionar: mm(t.rapid[0]), soltar: mm(t.rapid[1]) } : null,
    zona: t.zona ? { superior: mm(t.zona[0]), inferior: mm(t.zona[1]) } : null,
  };
}

/** Cor de cada tecla no Modo personalizado, ou null se o modo não usa cores por tecla. */
export function coresDoModo(modo) {
  if (!modo.luz.cores) return null;
  return Object.fromEntries(TECLAS.map((t) => [t.k, modo.luz.cores(grupoDe(t.k))]));
}

const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Comandos para deixar o teclado no modo, só os que mudam algo.
 * estado: { teclas: {k: {atuacao, rapid:{ligado,pressionar,soltar}, zona:{superior,inferior,ligado}}}, funcoes, polling, luz, cores }
 * Devolve [{ cmd, etapa, depois(estado) }] — `depois` atualiza o estado local quando o envio der certo.
 */
export function planejarTeclado(modo, estado) {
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
  for (const [f, v] of Object.entries(modo.funcoes)) {
    if (estado.funcoes?.[f] !== v) add('funcoes', K.gravarFuncao(f, v), (e) => { e.funcoes[f] = v; });
  }

  // 3) Cores por tecla (antes de trocar para o Modo personalizado, para ele já aparecer certo)
  // Como o site em setCustomMainLight: o teclado INTEIRO numa mensagem de 8 páginas (11 teclas cada, na
  // ordem do site). Mandar páginas soltas (nPag=1) o teclado confirma mas NÃO aplica pelo cabo (visto em 01/12).
  const cores = coresDoModo(modo);
  if (cores && Object.entries(cores).some(([k, cor]) => !igual(estado.cores?.[k] ?? null, cor))) {
    const pags = paginas(11);
    pags.forEach((ks, i) => {
      const parte = ks.map((k) => ({ tecla: k, cor: cores[k] ?? [0, 0, 0] }));
      add('luz', K.gravarCores(parte, i, pags.length), (e) => { e.cores ??= {}; for (const x of parte) e.cores[x.tecla] = x.cor; });
    });
  }

  // 4) Iluminação: efeito + cor/brilho/velocidade (mantém o que o modo não define)
  const luzAtual = estado.luz ?? {};
  const [r, g, b] = modo.luz.cor ?? [luzAtual.r ?? 255, luzAtual.g ?? 255, luzAtual.b ?? 255];
  const luz = {
    efeito: modo.luz.efeito,
    modoCor: modo.luz.modoCor ?? luzAtual.modoCor ?? K.MODO_COR.FIXA,
    r, g, b,
    brilho: modo.luz.brilho,
    velocidade: modo.luz.velocidade ?? luzAtual.velocidade ?? 1,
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
