// Teste do modo música (29/11/2026): com música tocando no PC, transmite pelo Mural cada efeito por alguns segundos e para.
(async () => {
  const $ = (s) => document.querySelector(s);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const vigia = setInterval(() => { const d = $('#confirmar'); if (d.open) ($('#conf-desc').textContent.startsWith('Transmitir o Mural') ? $('#conf-sim') : $('#conf-nao')).click(); }, 50);
  const r = [];
  try {
    $('#btn-conectar').click();
    for (let i = 0; i < 50 && $('#btn-ler').disabled; i++) await esperar(100);
    if ($('#btn-ler').disabled) throw new Error('não conectou');
    $('[data-sub=mural]').click(); $('#mural-cor').value = '#ff0050';
    for (const [modo, seg] of [['musica-espectro', 15], ['musica-pulso', 10], ['musica-ondas', 10]]) {
      $('#mural-modo').value = modo; $('#aviso').hidden = true;
      $('#mural-transmitir').click();
      const niveis = [];
      for (let i = 0; i < seg; i++) { await esperar(1000); niveis.push($('#musica-nivel').textContent.length - 5); }
      const erro = !$('#aviso').hidden && $('#aviso').classList.contains('erro') ? $('#aviso').textContent : '';
      $('#mural-transmitir').click(); await esperar(1200);
      r.push([modo, 'nível por segundo (0–8): ' + niveis.join(' '), erro || 'ok', ($('#log').textContent.match(/MURAL PARADO[^\n]*/g) || []).pop()]);
      if (erro) break;
    }
  } catch (e) { r.push(['interrompido', e.message]); }
  clearInterval(vigia);
  return r;
})()
