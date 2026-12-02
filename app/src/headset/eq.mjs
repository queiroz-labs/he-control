// Gera a configuração do Equalizer APO (formato texto documentado do projeto Equalizer APO).
// O app escreve só o próprio arquivo (he-control.txt, ver apo:gravar em main.js) e um "Include:" no config.txt.

export const FAIXAS_HZ = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const Q_PADRAO = 1.41;            // ~1 oitava por faixa
export const LIMITE_DB = 12;
export const ARQUIVO = 'he-control.txt';

export const PREDEFINICOES = {
  'Plano':            [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Jogo (passos)':    [-2, -1, 0, 0, 1, 2, 4, 5, 3, 1],
  'Música':           [4, 3, 1, 0, -1, 0, 1, 2, 3, 3],
  'Graves fortes':    [7, 6, 4, 1, 0, 0, 0, 0, 0, 0],
  'Voz / reuniões':   [-4, -3, -1, 1, 3, 4, 3, 2, 0, -2],
  'Filmes':           [3, 2, 1, 0, 0, 1, 2, 2, 1, 0],
  // CS2: corta o grave (explosões e o "ronco" do mapa mascaram os passos) e realça 2–8 kHz (passos, recarga, troca de arma)
  'CS2 (passos)':     [-6, -5, -3, -1, 0, 1, 3, 5, 4, 1],
  // Imersivo (história, Cyberpunk): em V, como cinema — grave encorpado e agudo com brilho, médio limpo para os diálogos
  'Imersivo':         [5, 4, 2, 0, -1, 0, 1, 3, 4, 3],
};

const num = (v) => (Math.round(v * 10) / 10).toFixed(1);

/**
 * @param {{ ligado:boolean, ganhos:number[], dispositivo:string }} eq
 *   dispositivo: o GUID do ponto de áudio (parte depois do "}." no id do Windows) — aplica só ao headset.
 */
export function gerarConfig({ ligado, ganhos, dispositivo }) {
  if (!Array.isArray(ganhos) || ganhos.length !== FAIXAS_HZ.length) throw new Error('São 10 faixas.');
  if (!ganhos.every((g) => Number.isFinite(g) && Math.abs(g) <= LIMITE_DB)) throw new Error(`Cada faixa vai de −${LIMITE_DB} a +${LIMITE_DB} dB.`);
  if (!/^\{[0-9a-fA-F-]{36}\}$/.test(dispositivo)) throw new Error('Dispositivo inválido.');
  const linhas = [
    '# Gerado pelo HE Control. Não edite à mão: o app reescreve este arquivo.',
    `Device: ${dispositivo}`,
  ];
  if (!ligado) { linhas.push('# Equalizador desligado'); return linhas.join('\r\n') + '\r\n'; }
  const maxPositivo = Math.max(0, ...ganhos);
  linhas.push(`Preamp: ${num(-maxPositivo)} dB`);   // evita distorção (clipping)
  FAIXAS_HZ.forEach((hz, i) => linhas.push(`Filter ${i + 1}: ON PK Fc ${hz} Hz Gain ${num(ganhos[i])} dB Q ${Q_PADRAO}`));
  return linhas.join('\r\n') + '\r\n';
}

/** GUID do ponto de áudio a partir do id do Windows ("{0.0.0.00000000}.{guid}"). */
export function guidDoId(id) {
  const m = /\}\.(\{[0-9a-fA-F-]{36}\})$/.exec(id || '');
  return m ? m[1] : null;
}
