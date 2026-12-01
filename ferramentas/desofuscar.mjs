// Desembaralha os textos de um bundle ofuscado (string-array + rotação), tratando o arquivo só como texto.
// O código do site NÃO é executado: só a conta aritmética de rotação, validada por regex antes.
// Uso: node deobf.mjs entrada.js saida.js
import { readFileSync, writeFileSync } from 'node:fs';

const [, , entrada, saida] = process.argv;
let src = readFileSync(entrada, 'utf8');

// 1) tabelas: function X(){let e=[`a`,`b`]...} ou function X(){let e=`a.b.c`.split(`.`)...}
const tabelas = {};
for (const m of src.matchAll(/function (\w+)\(\)\{(?:let|var|const) \w=(\[(?:`[^`]*`,?)+\]|`[^`]*`\.split\(`([^`]*)`\))/g)) {
  const corpo = m[2];
  tabelas[m[1]] = corpo.startsWith('[') ? [...corpo.matchAll(/`([^`]*)`/g)].map((x) => x[1]) : corpo.slice(1, corpo.indexOf('`', 1)).split(m[3]);
}
// 2) decodificadores: function D(e,t){let n=T();return(D=function(e,t){return n[e-=OFF]})(e,t)}
const dec = {};
for (const m of src.matchAll(/function (\w+)\(e,t\)\{(?:let|var) n=(\w+)\(\);return\(\1=function\(e,t\)\{return n\[e-=(\d+)\]\}\)\(e,t\)\}/g)) {
  if (tabelas[m[2]]) dec[m[1]] = { tab: m[2], off: +m[3] };
}
// 3) rotações: for(;;)try{if(EXPR==ALVO)break;t.push(t.shift())}
const expOk = /^[\d\s()+\-*/.]*$/;
function aplicarRotacao(decNome, expr, alvo) {
  const d = dec[decNome]; if (!d) return false;
  const arr = tabelas[d.tab];
  for (let i = 0; i < arr.length + 1; i++) {
    try {
      const conta = expr.replace(/parseInt\(\w+\((\d+)\)\)/g, (_, n) => String(parseInt(arr[+n - d.off])));
      if (expOk.test(conta.replace(/NaN/g, '0')) && !conta.includes('NaN') && Function(`return (${conta})`)() === alvo) return true;
    } catch {}
    arr.push(arr.shift());
  }
  return false;
}
let rot = 0, falhas = [];
// forma A: (function(){let e=DEC,t=TAB();for(;;)try{if(EXPR==ALVO)break;...
for (const m of src.matchAll(/\(function\(\)\{(?:let|var) (\w+)=(\w+),\w=\w+\(\);for\(;;\)try\{if\(([^{}]*?)==(\d+)\)break/g)) {
  aplicarRotacao(m[2], m[3], +m[4]) ? rot++ : falhas.push(m[2]);
}
// forma B: (function(e,t){var n=DEC,r=e();for(;;)try{if(EXPR===t)break;...}})(TAB,ALVO)
for (const m of src.matchAll(/\(function\(\w,\w\)\{(?:let|var) \w=(\w+),\w=\w\(\);for\(;;\)try\{if\(([^{}]*?)===?\w\)break.{0,120}?\}\)\((\w+),(\d+)\)/g)) {
  aplicarRotacao(m[1], m[2], +m[4]) ? rot++ : falhas.push(m[1]);
}

// 4) substituir chamadas DEC(N) e apelidos (x=DEC) pelo texto
const nomesDec = Object.keys(dec);
const apelido = new Map(nomesDec.map((n) => [n, n]));
const reTok = /\b(\w+)=(\w+)\b|\b(\w+)\((\d+)\)/g;
let saidaTxt = '', ult = 0, trocas = 0;
for (const m of src.matchAll(reTok)) {
  if (m[1]) { if (dec[m[2]] || (apelido.has(m[2]) && m[1] !== m[2])) apelido.set(m[1], apelido.get(m[2]) ?? m[2]); continue; }
  const alvo = apelido.get(m[3]); if (!alvo || !dec[alvo]) continue;
  const d = dec[alvo], s = tabelas[d.tab][+m[4] - d.off];
  if (s === undefined) continue;
  saidaTxt += src.slice(ult, m.index) + JSON.stringify(s); ult = m.index + m[0].length; trocas++;
}
saidaTxt += src.slice(ult);
writeFileSync(saida, saidaTxt);
console.log(`tabelas=${Object.keys(tabelas).length} decodificadores=${nomesDec.length} rotações=${rot} falhas=${falhas.length} [${falhas.slice(0, 8)}] trocas=${trocas}`);
