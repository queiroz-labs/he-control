// Gera app/src/teclado/modelos.json a partir dos arquivos de modelo do site oficial (0x<UUID>-*.js),
// já desembaralhados com ferramentas/desofuscar-modelos.mjs. Só lê texto: nada do site é executado.
//
// Uso: node ferramentas/modelos-do-site.mjs <pasta com os 0x*.js desembaralhados> [saida.json]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const [, , pasta, saida = 'app/src/teclado/modelos.json'] = process.argv;
if (!pasta) { console.error('uso: node ferramentas/modelos-do-site.mjs <pasta> [saida.json]'); process.exit(1); }

/** Recorta o objeto literal que começa em `ini` (o '{'), respeitando strings. */
function recortarObjeto(s, ini) {
  let nivel = 0, aspas = null;
  for (let i = ini; i < s.length; i++) {
    const c = s[i];
    if (aspas) { if (c === '\\') i++; else if (c === aspas) aspas = null; continue; }
    if (c === "'" || c === '"') aspas = c;
    else if (c === '{' || c === '[') nivel++;
    else if (c === '}' || c === ']') { if (--nivel === 0) return s.slice(ini, i + 1); }
  }
  throw new Error('objeto sem fim');
}

/**
 * Lê o objeto literal de dados num contexto vazio (sem require, process, rede ou arquivos), com limite de tempo.
 * Antes, troca a capa (new URL(...)) e nomes de variáveis soltos por null e RECUSA o texto se sobrar
 * qualquer parêntese — um objeto só de dados não tem chamadas de função.
 */
function lerObjeto(txt, variaveis = {}) {
  let t = txt.replace(/new URL\([^)]*\)\[['"]href['"]\]/g, 'null')
    .replace(/:([A-Za-z_$][\w$]*)(?=[,}])/g, (m, v) => (v === 'true' || v === 'false' || v === 'null' ? m : ':' + JSON.stringify(variaveis[v] ?? null)));
  const semTextos = t.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, '""');   // parênteses dentro de nomes valem: "K767-WL-M(PT)"
  if (/[()`]/.test(semTextos)) throw new Error('o objeto tem chamadas de função; não vou ler');
  return vm.runInNewContext('(' + t + ')', Object.create(null), { timeout: 1000 });
}

const modelos = {};
for (const f of readdirSync(pasta).filter((n) => /^0x[0-9a-f]{12}-/.test(n)).sort()) {
  const uuid = f.slice(0, 14);
  const s = readFileSync(join(pasta, f), 'utf8');
  const ini = s.search(/\(\{'metadata'/);
  if (ini >= 0) {
    // nomes guardados em variáveis do próprio arquivo (ex.: i='K784-WL')
    const variaveis = Object.fromEntries([...s.matchAll(/[,;{\s(]([a-z])=(['"])([^'"]{1,40})\2/g)].map((m) => [m[1], m[3]]));
    let d; try { d = lerObjeto(recortarObjeto(s, ini + 1), variaveis); } catch (e) { console.error(f, e.message); continue; }
    const teclas = (d.layout?.keycaps ?? []).map((k) => ({ id: k.id, x: k.x, y: k.y, w: k.width ?? 1, h: k.height ?? 1 }));
    modelos[uuid] = {
      nome: d.metadata?.productName ?? null,
      placa: d.metadata?.pcbModel ?? null,
      teclas,
      capacidades: d.capabilities ?? {},
    };
  } else {
    const base = s.match(/from'\.\/(0x[0-9a-f]{12})-/);
    if (base) modelos[uuid] = { variacaoDe: base[1] };
  }
}
// variação de variação → aponta direto para o modelo com layout
for (const [u, m] of Object.entries(modelos)) {
  let b = m.variacaoDe, passos = 0;
  while (b && modelos[b]?.variacaoDe && passos++ < 10) b = modelos[b].variacaoDe;
  if (m.variacaoDe) { if (modelos[b]?.teclas) m.variacaoDe = b; else delete modelos[u]; }
}
writeFileSync(saida, JSON.stringify({ geradoEm: new Date().toISOString().slice(0, 10), fonte: 'https://30112cz.redragonzone.com/keyboard', modelos }, null, 1) + '\n');
const com = Object.values(modelos).filter((m) => m.teclas).length;
console.log(`${Object.keys(modelos).length} modelos (${com} com layout próprio, ${Object.keys(modelos).length - com} variações) → ${saida}`);
