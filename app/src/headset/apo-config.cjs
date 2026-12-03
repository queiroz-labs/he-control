// Ajustes no config.txt do Equalizer APO (usado por apo:gravar em main.js).

// O instalador do Equalizer APO deixa um exemplo no config.txt: −6 dB e reforço de grave (example.txt) em todo
// dispositivo onde ele está. Com o equalizador do app, isso só abaixa o volume e muda o som do headset.
const EXEMPLO = [
  /^Preamp:\s*-6\s*dB$/i,
  /^Include:\s*example\.txt$/i,
  /^GraphicEQ:\s*25 0; 40 0; 63 0; 100 0; 160 0; 250 0; 400 0; 630 0; 1000 0; 1600 0; 2500 0; 4000 0; 6300 0; 10000 0; 16000 0;?$/i,
];

/** Tira o exemplo do instalador, só se as três linhas estiverem lá (senão, foi a pessoa que escreveu). */
function tirarExemplo(txt) {
  const linhas = String(txt).split(/\r?\n/);
  const eExemplo = (l) => EXEMPLO.some((r) => r.test(l.trim()));
  if (!EXEMPLO.every((r) => linhas.some((l) => r.test(l.trim())))) return txt;
  return linhas.filter((l) => !eExemplo(l)).join('\r\n');
}

module.exports = { tirarExemplo };
