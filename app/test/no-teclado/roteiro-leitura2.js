// Roteiro do 1º teste (autorizado em 28/11/2026): conectar e SÓ LER.
// Confirma automaticamente apenas comandos de leitura ("Ler ..."); qualquer outro é cancelado.
(async () => {
  const $ = (s) => document.querySelector(s);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const vigia = setInterval(() => {
    const d = $('#confirmar');
    if (d.open) (($('#conf-desc').textContent.startsWith('Ler')) ? $('#conf-sim') : $('#conf-nao')).click();
  }, 50);
  $('#btn-conectar').click();
  for (let i = 0; i < 50 && $('#btn-ler').disabled; i++) await esperar(100);
  if ($('#btn-ler').disabled) { clearInterval(vigia); return { erro: 'não conectou', aviso: $('#aviso').textContent }; }
  const t0 = performance.now();
  $('#btn-ler').click();
  for (let i = 0; i < 600; i++) {
    await esperar(100);
    const a = $('#aviso');
    if (!a.hidden && /lida|erro|não|cancel|inesperad|tempo|fora|inválid/i.test(a.textContent)) break;
  }
  clearInterval(vigia);
  const resumo = { aviso: $('#aviso').textContent, segundos: Math.round((performance.now() - t0) / 100) / 10, bateria: $('#bateria').textContent,
    luz: { efeito: $('#luz-efeito').selectedOptions[0]?.text, aleatoria: $('#luz-aleatoria').checked, cor: $('#luz-cor').value, brilho: $('#luz-brilho').value, vel: $('#luz-vel').value },
    socd: $("#socd-lista").textContent, funcoes: Object.fromEntries([...document.querySelectorAll("[data-funcao]")].map(c=>[c.dataset.funcao,c.checked])), hibernacao: $("#fn-hibernacao").value };
  for (const modo of ['atuacao', 'rapid', 'tecla']) {
    $('#mostrar').value = modo; $('#mostrar').dispatchEvent(new Event('change'));
    const cont = {};
    document.querySelectorAll('.tecla').forEach((t) => { const v = t.querySelector('small')?.textContent ?? '(sem)'; (cont[v] ||= []).push(t.querySelector('span').textContent); });
    resumo[modo] = Object.fromEntries(Object.entries(cont).map(([v, ks]) => [v, ks.length > 6 ? `${ks.length} teclas` : ks.join(' ')]));
  }
  $('#mostrar').value = 'atuacao'; $('#mostrar').dispatchEvent(new Event('change'));
  const log = $('#log').textContent.trim().split('\n');
  resumo.registro = { linhas: log.length, enviosDiferentes: [...new Set(log.filter((l) => l.includes('ENVIO')).map((l) => l.split(' ').slice(2, 6).join(' ')))].slice(0, 12) };
  return resumo;
})()
