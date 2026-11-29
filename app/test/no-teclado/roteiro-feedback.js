// 5º teste (autorizado em 28/11/2026): Feedback visual por ~30 s com o usuário apertando teclas.
(async () => {
  const $ = (s) => document.querySelector(s);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const PERMITIDOS = ['Ligar/manter o monitoramento', 'Parar o monitoramento'];
  const confirmados = [];
  const vigia = setInterval(() => {
    const d = $('#confirmar'); if (!d.open) return;
    const desc = $('#conf-desc').textContent; const ok = PERMITIDOS.some((p) => desc.startsWith(p));
    confirmados.push((ok ? 'OK ' : 'CANCELADO ') + desc + ' | ' + $('#conf-bytes').textContent.split('\n')[0]);
    (ok ? $('#conf-sim') : $('#conf-nao')).click();
  }, 50);
  $('#btn-conectar').click();
  for (let i = 0; i < 50 && $('#btn-ler').disabled; i++) await esperar(100);
  $('[data-sub=feedback]').click();
  $('#fb-botao').click();
  const picos = {}; let amostras = 0; let erros = [];
  // espera a primeira tecla apertada de verdade (até 2 min), depois grava 20 s
  const tEspera = performance.now(); let esperouMs = null;
  while (performance.now() - tEspera < 120000) { await esperar(200); if (window.__fbDiag.maxPassos > 20) { esperouMs = Math.round(performance.now() - tEspera); break; } }
  const t0 = performance.now();
  while (performance.now() - t0 < 20000) {
    await esperar(150); amostras++;
    const k = $('#fb-tecla').textContent; const p = parseFloat($('#fb-pico').textContent.replace(',', '.'));
    if (k !== '—') picos[k] = Math.max(picos[k] || 0, p);
    const a = $('#aviso'); if (!a.hidden && a.classList.contains('erro')) erros.push(a.textContent);
  }
  const ativoNoFim = $('#fb-botao').textContent;
  $('#fb-botao').click(); await esperar(1500);
  clearInterval(vigia);
  const dg = window.__fbDiag;
  return { esperouPrimeiraTeclaMs: esperouMs, diag: { ...dg, teclas: Object.fromEntries(Object.entries(dg.teclas).filter(([, v]) => v > 20).map(([k, v]) => [Number(k).toString(16), (v * 0.005).toFixed(3) + ' mm'])) }, picosPorTecla: picos, botaoAntesDeParar: ativoNoFim, botaoDepois: $('#fb-botao').textContent, erros: [...new Set(erros)], confirmados };
})()
