// Verificação do headset (29/11/2026): mudo do fone e do microfone liga e desliga pelo app; nada vai ao fone (é o Windows).
(async () => {
  const $ = (s) => document.querySelector(s);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const r = [];
  $('[data-aba=headset]').click();
  for (let i = 0; i < 100 && !/conectado|não encontrado/.test($('#hs-estado').textContent); i++) await esperar(100);
  r.push(['estado', $('#hs-estado').textContent]);
  r.push(['apo', $('#apo-aviso').textContent.slice(0, 120)]);
  const ler = async () => { $('#hs-atualizar').click(); await esperar(2500); return { volFone: $('#hs-vol-saida').value, mudoFone: $('#hs-mudo-saida').checked, volMic: $('#hs-vol-mic').value, mudoMic: $('#hs-mudo-mic').checked }; };
  r.push(['antes', await ler()]);
  for (const id of ['hs-mudo-saida', 'hs-mudo-mic']) {
    const c = $('#' + id); const orig = c.checked;
    c.checked = !orig; c.dispatchEvent(new Event('change')); await esperar(2000);
    r.push([id + ' trocado', await ler()]);
    c.checked = orig; c.dispatchEvent(new Event('change')); await esperar(2000);
    r.push([id + ' de volta', await ler()]);
  }
  r.push(['aviso', $('#aviso').hidden ? '' : $('#aviso').textContent]);
  r.push(['eq faixas', document.querySelectorAll('#eq-faixas input').length, 'predefs', [...$('#eq-predef').options].map((o) => o.text).join(', ')]);
  return r;
})()
