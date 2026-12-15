// Gasto de bateria (%/h) por configuração, a partir do bateria.csv que o app grava.
// Uso: node ferramentas/analisar-bateria.mjs [caminho do bateria.csv]
import fs from 'node:fs';
import path from 'node:path';

const arq = process.argv[2] ?? path.join(process.env.APPDATA ?? '', 'HE Control', 'bateria.csv');
const [cab, ...linhas] = fs.readFileSync(arq, 'utf8').trim().split(/\r?\n/);
const cols = cab.split(',');
const leituras = linhas.map((l) => Object.fromEntries(l.split(',').map((v, i) => [cols[i], v])))
  .map((r) => ({ ...r, t: Date.parse(r.data), pct: r.pct === '' ? null : Number(r.pct) }));

const MAX_INTERVALO_H = 3;   // mais que isso entre duas leituras: o app ficou fechado, não conta
const grupos = {};           // dimensão -> valor -> { h, caiu }
const somar = (dim, val, h, caiu) => {
  const g = ((grupos[dim] ??= {})[val] ??= { h: 0, caiu: 0 });
  g.h += h; g.caiu += caiu;
};

let ant = null;
for (const r of leituras) {
  if (r.pct == null) continue;
  if (ant && ant.carregando === '0' && r.carregando === '0' && r.conexao === ant.conexao && r.pct <= ant.pct) {
    const h = (r.t - ant.t) / 3600e3;
    if (h > 0 && h <= MAX_INTERVALO_H) {
      const caiu = ant.pct - r.pct;
      // leituras seguidas (30 s) = teclado acordado; buraco maior = dormiu ou ficou sem resposta
      if (h > 2 / 60) somar('estado', 'dormindo / sem resposta', h, caiu);
      else {
        somar('estado', Number(r.ociosoS) < 60 ? 'acordado, em uso' : 'acordado, parado', h, caiu);
        somar('taxa de retorno', `${ant.pollingHz} Hz`, h, caiu);
        somar('brilho', ant.brilho, h, caiu);
        somar('modo', ant.modo || '(nenhum)', h, caiu);
        somar('economia de energia', ant.economia, h, caiu);
        somar('Mural', ant.mural === '1' ? 'ligado' : 'desligado', h, caiu);
        somar('conexão', ant.conexao, h, caiu);
      }
    }
  }
  ant = r;
}

const ini = leituras[0]?.data, fim = leituras.at(-1)?.data;
console.log(`${leituras.length} leituras de ${ini} a ${fim}\n(só descarga, sem carregar; grupos com menos de 30 min ficam de fora)\n`);
for (const [dim, vals] of Object.entries(grupos)) {
  console.log(dim);
  for (const [v, g] of Object.entries(vals).sort((a, b) => b[1].caiu / b[1].h - a[1].caiu / a[1].h)) {
    if (g.h < 0.5) continue;
    const porH = g.caiu / g.h;
    console.log(`  ${String(v).padEnd(26)} ${g.h.toFixed(1).padStart(6)} h  ${String(g.caiu).padStart(4)} %  ${porH.toFixed(1).padStart(5)} %/h  ~${porH > 0 ? Math.round(100 / porH) : '∞'} h de bateria`);
  }
  console.log();
}
