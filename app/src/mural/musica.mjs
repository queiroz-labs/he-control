// Modo música do app (próprio, não copia o WebEnfTool): transforma o espectro do som do PC em cores por tecla,
// que vão ao teclado pelo Mural (mesmo protocolo que o site usa para o Mural).

/** Cor HSV (h 0..1) → [r,g,b] 0..255 */
export function hsv(h, s, v) {
  const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][((i % 6) + 6) % 6];
  return [r, g, b].map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255));
}

/**
 * Agrupa as magnitudes de uma FFT (0..255, como AnalyserNode.getByteFrequencyData) em n faixas logarítmicas
 * entre fMin e fMax. Devolve valores 0..1.
 */
export function bandas(freq, taxa, n = 16, fMin = 40, fMax = 16000) {
  const hzPorBin = taxa / 2 / freq.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = fMin * (fMax / fMin) ** (i / n), b = fMin * (fMax / fMin) ** ((i + 1) / n);
    const ia = Math.max(1, Math.floor(a / hzPorBin)), ib = Math.max(ia + 1, Math.ceil(b / hzPorBin));
    let s = 0, c = 0;
    for (let k = ia; k < ib && k < freq.length; k++) { s += freq[k]; c++; }
    out.push(c ? s / c / 255 : 0);
  }
  return out;
}

/** Ganho automático: acompanha o pico recente para o efeito não ficar sempre cheio nem sempre apagado. */
export class GanhoAutomatico {
  constructor(queda = 0.995, piso = 0.08) { this.pico = piso; this.queda = queda; this.piso = piso; }
  aplicar(vals, sensibilidade = 1) {
    const max = Math.max(...vals);
    this.pico = Math.max(this.piso, max, this.pico * this.queda);
    return vals.map((v) => Math.min(1, (v / this.pico) * sensibilidade));
  }
}

export const EFEITOS_MUSICA = {
  espectro: 'Espectro (barras de frequência)',
  pulso: 'Pulso no grave (o teclado todo pisca com a batida)',
  ondas: 'Arco-íris que respira com o som',
};

/**
 * Gera o quadro de cores.
 * teclas: [{ k, coluna (0..~16.5), linha (0 = fileira de cima … 5 = de baixo) }]
 * niveis: n faixas 0..1 (já com ganho), t: segundos, cor: [r,g,b] da escolha da pessoa (usada no pulso)
 */
export function quadroMusica(efeito, teclas, niveis, t, cor = [255, 0, 60]) {
  const n = niveis.length, largura = 16.5, linhas = 6;
  const out = {};
  const grave = Math.max(niveis[0] ?? 0, niveis[1] ?? 0, niveis[2] ?? 0);
  for (const { k, coluna, linha } of teclas) {
    const faixa = Math.min(n - 1, Math.floor((coluna / largura) * n));
    const nivel = niveis[faixa] ?? 0;
    if (efeito === 'espectro') {
      const altura = Math.round(nivel * linhas);            // quantas fileiras acendem, de baixo para cima
      const acesa = (linhas - 1 - linha) < altura;
      // verde embaixo → amarelo → vermelho em cima
      out[k] = acesa ? hsv(0.33 * (linha / (linhas - 1)), 1, 1) : [0, 0, 0];
    } else if (efeito === 'pulso') {
      const v = Math.pow(grave, 1.6);
      out[k] = cor.map((c) => Math.round(c * (0.05 + 0.95 * v)));
    } else {
      out[k] = hsv(((coluna / largura) + t * 0.15) % 1, 1, 0.08 + 0.92 * nivel);
    }
  }
  return out;
}
