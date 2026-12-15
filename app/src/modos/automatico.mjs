// Troca automática de modo pelo programa aberto (ou em foco). Puro e testável.
// O processo principal informa os programas abertos e o que está em primeiro plano; aqui só se decide.

export const REGRAS_SUGERIDAS = [
  { exe: 'cs2.exe', modo: 'cs2', quando: 'aberto' },
  { exe: 'Cyberpunk2077.exe', modo: 'imersivo', quando: 'aberto' },
  { exe: 'Spotify.exe', modo: 'musica', quando: 'em-foco' },
];

export const MODO_NORMAL = 'padrao';
const norm =(s) => String(s ?? '').trim().toLowerCase();

/** Confere e limpa a lista de regras (vinda do arquivo ou da tela). */
export function limparRegras(regras, idsValidos) {
  if (!Array.isArray(regras)) return [];
  const vistas = new Set();
  return regras.slice(0, 50).map((r) => ({
    exe: String(r?.exe ?? '').trim().slice(0, 80),
    modo: String(r?.modo ?? ''),
    quando: r?.quando === 'em-foco' ? 'em-foco' : 'aberto',
  })).filter((r) => /^[^\\/:*?"<>|]+\.exe$/i.test(r.exe) && (!idsValidos || idsValidos.has(r.modo))
    && !vistas.has(norm(r.exe)) && vistas.add(norm(r.exe)));
}

/** A primeira regra (na ordem da lista) cujo programa está aberto / em foco. */
export function regraAtiva(regras, abertos, foco) {
  const abertosN = new Set([...abertos].map(norm)), focoN = norm(foco);
  return regras.find((r) => (r.quando === 'em-foco' ? focoN === norm(r.exe) : abertosN.has(norm(r.exe)))) ?? null;
}

/**
 * Decide o que fazer quando mudam os programas.
 * auto = { exe: programa da regra que trocou o modo (ou null), antes: modo de antes da troca }
 * Devolve { aplicar: id do modo a aplicar ou null, auto: novo estado }.
 * - regra ativa nova → guarda o modo atual (só na primeira) e aplica o da regra;
 * - nenhuma regra ativa e havia uma → volta ao modo de antes;
 * - nada mudou → não faz nada (respeita o modo escolhido à mão).
 */
export function decidirModo({ regras, abertos, foco, atual, auto }) {
  const a = auto ?? { exe: null, antes: null };
  const r = regraAtiva(regras, abertos, foco);
  if (r) {
    if (norm(r.exe) === norm(a.exe)) return { aplicar: null, auto: a };
    let antes = a.exe ? a.antes : atual;
    // sem modo de antes, ou já estava no modo do programa (ex.: o app abriu com o jogo aberto): volta ao Padrão
    if (!antes || antes === r.modo) antes = MODO_NORMAL;
    return { aplicar: r.modo !== atual ? r.modo : null, auto: { exe: r.exe, antes } };
  }
  if (a.exe) return { aplicar: a.antes && a.antes !== atual ? a.antes : null, auto: { exe: null, antes: null } };
  return { aplicar: null, auto: a };
}
