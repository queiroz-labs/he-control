// Desembaralha arquivos no estilo javascript-obfuscator (_0x1234). Só texto: o código do site NÃO é executado;
// só a conta aritmética de rotação (validada por regex) é calculada.
// Uso: node deobf2.mjs entrada.js saida.js
import { readFileSync, writeFileSync } from 'node:fs';
const [, , entrada, saida] = process.argv;
let src = readFileSync(entrada, 'utf8');

const strLit = /'((?:[^'\\]|\\.)*)'/g;
const tabelas = {};
for (const m of src.matchAll(/function (_0x[0-9a-f]+)\(\)\{(?:var|const|let) _0x[0-9a-f]+=\[((?:'(?:[^'\\]|\\.)*',?)+)\];/g)) {
  tabelas[m[1]] = [...m[2].matchAll(strLit)].map((x) => JSON.parse('"' + x[1].replace(/\\'/g, "'").replace(/"/g, '\\"') + '"'));
}
const dec = {};
for (const m of src.matchAll(/function (_0x[0-9a-f]+)\((_0x[0-9a-f]+),_0x[0-9a-f]+\)\{\2=\2-(0x[0-9a-f]+);(?:var|const|let) _0x[0-9a-f]+=(_0x[0-9a-f]+)\(\);/g)) {
  if (tabelas[m[4]]) dec[m[1]] = { tab: m[4], off: parseInt(m[3]) };
}
const ok = /^[\d\s()+\-*/.]*$/;
let rot = 0;
for (const m of src.matchAll(/\(function\((_0x[0-9a-f]+),(_0x[0-9a-f]+)\)\{(?:var|const|let) (_0x[0-9a-f]+)=(_0x[0-9a-f]+),_0x[0-9a-f]+=\1\(\);while\(!!\[\]\)\{try\{(?:var|const|let) _0x[0-9a-f]+=([^;]+);if\(_0x[0-9a-f]+===\2\)break;/g)) {
  const resto = src.slice(m.index + m[0].length, m.index + m[0].length + 300);
  const fim = resto.match(/\}\((_0x[0-9a-f]+),(0x[0-9a-f]+)\)\)/); if (!fim) continue;
  const d = dec[m[4]]; if (!d || d.tab !== fim[1]) continue;
  const arr = tabelas[d.tab], alvo = parseInt(fim[2]);
  for (let i = 0; i <= arr.length; i++) {
    const conta = m[5].replace(/parseInt\(_0x[0-9a-f]+\((0x[0-9a-f]+)\)\)/g, (_, n) => String(parseInt(arr[parseInt(n) - d.off]))).replace(/0x[0-9a-f]+/g, (h) => String(parseInt(h)));
    if (!conta.includes('NaN') && ok.test(conta)) { try { if (Function(`return (${conta})`)() === alvo) { rot++; break; } } catch {} }
    arr.push(arr.shift());
  }
}
// substitui DEC(0x..) e apelidos (const _0xA=_0xDEC)
const apelido = new Map(Object.keys(dec).map((n) => [n, n]));
let out = '', ult = 0, trocas = 0;
for (const m of src.matchAll(/(_0x[0-9a-f]+)=(_0x[0-9a-f]+)\b|(_0x[0-9a-f]+)\((0x[0-9a-f]+)\)/g)) {
  if (m[1]) { if (apelido.has(m[2])) apelido.set(m[1], apelido.get(m[2])); continue; }
  const a = apelido.get(m[3]); if (!a) continue;
  const s = tabelas[dec[a].tab][parseInt(m[4]) - dec[a].off]; if (s === undefined) continue;
  out += src.slice(ult, m.index) + JSON.stringify(s); ult = m.index + m[0].length; trocas++;
}
out += src.slice(ult);
writeFileSync(saida, out);
console.error(`${entrada.split(/[\\/]/).pop()}: tabelas=${Object.keys(tabelas).length} dec=${Object.keys(dec).length} rot=${rot} trocas=${trocas}`);
