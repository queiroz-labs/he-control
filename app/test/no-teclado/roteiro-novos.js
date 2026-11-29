// Testes autorizados em 29/11/2026: troca de efeito, bloqueio do Win, Mural (5 s) e volume do fone. Tudo desfeito.
(async () => {
  const $ = (s) => document.querySelector(s);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const PERMITIDOS = ['Ler', 'Trocar só o efeito', 'Gravar uma das funções básicas'];
  const confirmados = [];
  const vigia = setInterval(() => {
    const d = $('#confirmar'); if (!d.open) return;
    const desc = $('#conf-desc').textContent; const bytes = $('#conf-bytes').textContent;
    const ok = PERMITIDOS.some((p) => desc.startsWith(p)) || bytes.startsWith('08 07 00 1d ff 00 00 51');
    confirmados.push((ok ? 'OK ' : 'CANCELADO ') + desc + ' | ' + bytes.split('\n')[0].slice(0, 40));
    (ok ? $('#conf-sim') : $('#conf-nao')).click();
  }, 50);
  const passos = [];
  const fazer = async (nome, fn, re) => {
    $('#aviso').hidden = true; fn();
    for (let i = 0; i < 600; i++) {
      await esperar(100); const a = $('#aviso');
      if (!a.hidden && a.classList.contains('erro')) { passos.push([nome, 'ERRO: ' + a.textContent]); throw new Error('parado'); }
      if (!a.hidden && re.test(a.textContent)) { passos.push([nome, a.textContent]); return; }
    }
    passos.push([nome, 'sem resposta']); throw new Error('parado');
  };
  const logEnvios = () => $('#log').textContent.trim().split('\n').filter((l) => /ENVIO {5}66/.test(l)).length;
  try {
    $('#btn-conectar').click();
    for (let i = 0; i < 50 && $('#btn-ler').disabled; i++) await esperar(100);
    await fazer('ler', () => $('#btn-ler').click(), /lida/);

    // 1. efeito
    $('[data-sub=luz]').click();
    $('#luz-efeito').value = '3';
    await fazer('efeito -> Arco-íris dos sonhos', () => $('#luz-aplicar').click(), /Iluminação aplicada/);
    await esperar(4000);
    $('#luz-efeito').value = '15';
    await fazer('efeito -> Moinho giratório', () => $('#luz-aplicar').click(), /Iluminação aplicada/);

    // 2. bloqueio do Win
    $('[data-sub=funcoes]').click();
    const win = $('[data-funcao=bloqueioWin]');
    win.checked = true;
    await fazer('Win bloqueado', () => $('#fn-aplicar').click(), /Funções básicas aplicadas/);
    await esperar(1500);
    win.checked = false;
    await fazer('Win liberado', () => $('#fn-aplicar').click(), /Funções básicas aplicadas/);

    // 3. Mural: vermelho por 5 s, depois preto
    $('[data-sub=mural]').click();
    $('#mural-cor').value = '#ff0000'; $('#mural-preencher').click(); $('#mural-modo').value = 'pintura';
    $('#aviso').hidden = true;
    $('#mural-transmitir').click();
    await esperar(5000);
    const erroMural = !$('#aviso').hidden && $('#aviso').classList.contains('erro') ? $('#aviso').textContent : null;
    $('#mural-transmitir').click();
    await esperar(800);
    passos.push(['mural', erroMural || 'ok', $('#log').textContent.match(/MURAL PARADO[^\n]*/)?.[0] || '(sem registro)']);
    await esperar(3000);
    await fazer('reler', () => $('#btn-ler').click(), /lida/);
    passos.push(['final luz', $('#luz-efeito').selectedOptions[0]?.text + ' brilho ' + $('#luz-brilho').value + ' vel ' + $('#luz-vel').value + ' aleat ' + $('#luz-aleatoria').checked]);
    passos.push(['final funcoes', JSON.stringify(Object.fromEntries([...document.querySelectorAll('[data-funcao]')].map((c) => [c.dataset.funcao, c.checked]))) + ' hib ' + $('#fn-hibernacao').value]);
  } catch (e) { passos.push(['interrompido', e.message]); }
  clearInterval(vigia);
  return { passos, confirmados };
})()
