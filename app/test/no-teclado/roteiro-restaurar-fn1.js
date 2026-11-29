// Autorizado em 29/11/2026: devolver G da camada Fn1 ao original (G) e conferir tudo com uma leitura completa.
(async () => {
  const $ = (s) => document.querySelector(s);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const confirmados = [];
  const vigia = setInterval(() => {
    const d = $('#confirmar'); if (!d.open) return;
    const desc = $('#conf-desc').textContent; const bytes = $('#conf-bytes').textContent;
    const ok = desc.startsWith('Ler') || (desc.startsWith('Mudar a função') && bytes.startsWith('09 03 02 00 01 00 06 00 2f 00 00 00 0a'));
    confirmados.push((ok ? 'OK ' : 'CANCELADO ') + desc + ' | ' + bytes.split('\n')[0]);
    (ok ? $('#conf-sim') : $('#conf-nao')).click();
  }, 50);
  const passos = [];
  const fazer = async (nome, fn, re) => {
    $('#aviso').hidden = true; fn();
    for (let i = 0; i < 900; i++) {
      await esperar(100); const a = $('#aviso');
      if (!a.hidden && a.classList.contains('erro')) { passos.push([nome, 'ERRO: ' + a.textContent]); throw new Error('parado'); }
      if (!a.hidden && re.test(a.textContent)) { passos.push([nome, a.textContent]); return; }
    }
    passos.push([nome, 'sem resposta']); throw new Error('parado');
  };
  try {
    $('#btn-conectar').click();
    for (let i = 0; i < 50 && $('#btn-ler').disabled; i++) await esperar(100);
    await fazer('ler', () => $('#btn-ler').click(), /lida/);
    $('[data-sub=remap]').click();
    $('[data-sel=nenhuma]').click(); document.querySelector('.tecla[data-k="47"]').click();
    $('#remap-camada').value = '2';
    await fazer('Fn1 G restaurar', () => $('#remap-restaurar').click(), /restaurada/);
    passos.push(['remap-atual', $('#remap-atual').textContent]);
    // conferências
    const log = $('#log').textContent;
    passos.push(['leitura Fn1 G depois', (log.match(/RECEBIDO.*\n/g) || []).length + ' linhas recebidas']);
    passos.push(['avançadas', $('#socd-lista').textContent]);
    const zonas = {}; for (const t of document.querySelectorAll('.tecla')) {}
    passos.push(['funções', JSON.stringify(Object.fromEntries([...document.querySelectorAll('[data-funcao]')].map((c) => [c.dataset.funcao, c.checked]))) + ' hib ' + $('#fn-hibernacao').value + ' polling ' + $('#fn-polling').selectedOptions[0]?.text + ' perfil ' + $('#fn-perfil').selectedOptions[0]?.text]);
    passos.push(['luz', $('#luz-efeito').selectedOptions[0]?.text + ' brilho ' + $('#luz-brilho').value + ' vel ' + $('#luz-vel').value + ' aleat ' + $('#luz-aleatoria').checked]);
    for (const m of ['atuacao', 'rapid', 'zona', 'cor']) {
      $('#mostrar').value = m; $('#mostrar').dispatchEvent(new Event('change'));
      const c = {}; document.querySelectorAll('.tecla').forEach((t) => { const v = t.querySelector('small')?.textContent ?? '(sem)'; c[v] = (c[v] || 0) + 1; });
      passos.push(['final ' + m, JSON.stringify(c)]);
    }
    $('#mostrar').value = 'tecla'; $('#mostrar').dispatchEvent(new Event('change'));
    const mud = [...document.querySelectorAll('.tecla small.mudou')].map((s) => s.parentElement.querySelector('span').textContent);
    passos.push(['teclas remapeadas (camada padrão)', mud.join(' ') || 'nenhuma']);
  } catch (e) { passos.push(['interrompido', e.message]); }
  clearInterval(vigia);
  return { passos, confirmados };
})()
