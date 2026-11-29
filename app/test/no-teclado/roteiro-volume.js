// Teste autorizado em 29/11/2026: volume do fone H510 +2% e de volta (pelo Windows, nada vai ao fone).
(async () => {
  const $ = (s) => document.querySelector(s);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const r = [];
  $('[data-aba=headset]').click();
  for (let i = 0; i < 100 && !/conectado|não encontrado/.test($('#hs-estado').textContent); i++) await esperar(100);
  r.push(['estado', $('#hs-estado').textContent]);
  const v = $('#hs-vol-saida'); const orig = Number(v.value); r.push(['antes', orig]);
  const mudar = async (n) => { v.value = n; v.dispatchEvent(new Event('change')); await esperar(2500); $('#hs-atualizar').click(); await esperar(2500); return Number(v.value); };
  r.push(['depois de +2', await mudar(Math.min(100, orig + 2))]);
  r.push(['de volta', await mudar(orig)]);
  r.push(['aviso', $('#aviso').hidden ? '' : $('#aviso').textContent]);
  return r;
})()
