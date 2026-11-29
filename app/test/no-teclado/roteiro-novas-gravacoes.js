// Autorizado em 29/11/2026: testar no teclado cada gravação nova do app v0.3.0 e desfazer em seguida.
(async () => {
  const $ = (s) => document.querySelector(s);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const PERMITIDOS = ['Ler', 'Gravar uma tecla avançada', 'Apagar a função avançada', 'Criar SOCD', 'Mudar a função', 'Gravar a zona morta',
    'Gravar cores', 'Trocar o perfil', 'Mudar a taxa'];
  const confirmados = [];
  const vigia = setInterval(() => {
    const d = $('#confirmar'); if (!d.open) return;
    const desc = $('#conf-desc').textContent; const ok = PERMITIDOS.some((p) => desc.startsWith(p));
    confirmados.push((ok ? 'OK ' : 'CANCELADO ') + desc + ' | ' + $('#conf-bytes').textContent.split('\n')[0].slice(0, 60));
    (ok ? $('#conf-sim') : $('#conf-nao')).click();
  }, 50);
  const passos = [];
  const fazer = async (nome, fn, re) => {
    $('#aviso').hidden = true; fn();
    for (let i = 0; i < 1200; i++) {
      await esperar(100); const a = $('#aviso');
      if (!a.hidden && a.classList.contains('erro')) { passos.push([nome, 'ERRO: ' + a.textContent]); throw new Error('parado'); }
      if (!a.hidden && re.test(a.textContent)) { passos.push([nome, a.textContent]); return; }
    }
    passos.push([nome, 'sem resposta']); throw new Error('parado');
  };
  const sel = (...ks) => { $('[data-sel=nenhuma]').click(); for (const k of ks) document.querySelector(`.tecla[data-k="${k}"]`).click(); };
  const alvo = (id, texto) => { const s = $('#' + id); const o = [...s.options].find((x) => x.text === texto); if (!o) throw new Error('opção ' + texto); s.value = o.value; };
  const tipo = (t) => { $('#av-tipo').value = t; $('#av-tipo').dispatchEvent(new Event('change')); };
  const lista = () => $('#socd-lista').textContent;
  const apagarTudoAv = async (nome) => {
    for (let i = 0; i < 3 && $('#socd-lista button'); i++) await fazer(nome, () => $('#socd-lista button').click(), /apagada/);
    passos.push(['  lista', lista()]);
  };
  const G = 47, A = 0x2b, D = 0x2d;
  try {
    $('#btn-conectar').click();
    for (let i = 0; i < 50 && $('#btn-ler').disabled; i++) await esperar(100);
    await fazer('ler', () => $('#btn-ler').click(), /lida/);

    // 1. teclas avançadas (CONTINUAR=1 pula as 5 primeiras, já testadas, e limpa sobras antes)
    $('[data-sub=socd]').click();
    passos.push(['  lista inicial', lista()]);
    await apagarTudoAv('limpeza inicial');
    if (!window.CONTINUAR) {
    sel(G); tipo('mpt'); alvo('av-mpt-c0', '1'); alvo('av-mpt-c1', '2'); alvo('av-mpt-c2', '3');
    await fazer('MPT G', () => $('#av-criar').click(), /criada/); passos.push(['  lista', lista()]); await apagarTudoAv('MPT apagar');
    sel(G); tipo('mt'); alvo('av-mt-tocar', '2'); alvo('av-mt-segurar', '1');
    await fazer('MT G', () => $('#av-criar').click(), /criada/); passos.push(['  lista', lista()]); await apagarTudoAv('MT apagar');
    sel(G); tipo('tgl'); alvo('av-tgl-c', '1');
    await fazer('TGL G', () => $('#av-criar').click(), /criada/); passos.push(['  lista', lista()]); await apagarTudoAv('TGL apagar');
    sel(G); tipo('fim'); alvo('av-fim-c', '1');
    await fazer('FIM G', () => $('#av-criar').click(), /criada/); passos.push(['  lista', lista()]); await apagarTudoAv('FIM apagar');
    sel(G); tipo('dks'); alvo('av-dks-c0', '1'); alvo('av-dks-c1', '2'); alvo('av-dks-c2', '3'); alvo('av-dks-c3', '4');
    await fazer('DKS G', () => $('#av-criar').click(), /criada/); passos.push(['  lista', lista()]); await apagarTudoAv('DKS apagar');
    }
    sel(A, D); tipo('socd'); $('#av-socd-modo').value = '3';
    await fazer('SOCD A+D absoluta 1ª', () => $('#av-criar').click(), /criada/); passos.push(['  lista', lista()]); await apagarTudoAv('SOCD apagar');

    // 2. Fn1
    $('[data-sub=remap]').click(); sel(G); $('#remap-camada').value = '2'; alvo('remap-alvo', 'Volume +');
    await fazer('Fn1 G -> Volume +', () => $('#remap-aplicar').click(), /remapeada/);
    await fazer('Fn1 G restaurar', () => $('#remap-restaurar').click(), /restaurada/); passos.push(['  ', $('#remap-atual').textContent]);
    $('#remap-camada').value = '0';

    // 3. zona morta
    $('[data-sub=mag]').click(); sel(G);
    $('#zm-ligado').checked = true; $('#zm-sup').value = '0.135'; $('#zm-inf').value = '0.125';
    await fazer('Zona G ligar 0,135/0,125', () => $('#zm-aplicar').click(), /Zona morta aplicada/);
    $('#zm-ligado').checked = false; $('#zm-sup').value = '0.13';
    await fazer('Zona G desligar 0,13/0,125', () => $('#zm-aplicar').click(), /Zona morta aplicada/);

    // 4. cores por tecla
    $('[data-sub=luz]').click(); sel(G); $('#cores-cor').value = '#ff0000';
    await fazer('Cor G vermelha', () => $('#cores-pintar').click(), /Cores gravadas/);
    await fazer('Cor G apagar', () => $('#cores-apagar').click(), /Cores apagadas/);

    // 5. taxa de retorno
    $('[data-sub=funcoes]').click();
    $('#fn-polling').value = '0'; await fazer('Polling 1000', () => $('#fn-aplicar').click(), /aplicadas/);
    await esperar(3000);
    $('#fn-polling').value = '6'; await fazer('Polling 2000', () => $('#fn-aplicar').click(), /aplicadas/);
    await esperar(3000);

    // 6. perfil do teclado (cada troca relê tudo)
    $('#fn-perfil').value = '1'; await fazer('Perfil 2', () => $('#fn-perfil-trocar').click(), /lida/);
    passos.push(['  luz no perfil 2', $('#luz-efeito').selectedOptions[0]?.text + ' brilho ' + $('#luz-brilho').value]);
    $('#fn-perfil').value = '0'; await fazer('Perfil 1', () => $('#fn-perfil-trocar').click(), /lida/);

    // conferência final (a troca para o perfil 1 já releu tudo)
    passos.push(['final funções', JSON.stringify(Object.fromEntries([...document.querySelectorAll('[data-funcao]')].map((c) => [c.dataset.funcao, c.checked]))) + ' hib ' + $('#fn-hibernacao').value + ' polling ' + $('#fn-polling').selectedOptions[0]?.text + ' perfil ' + $('#fn-perfil').selectedOptions[0]?.text]);
    passos.push(['final luz', $('#luz-efeito').selectedOptions[0]?.text + ' brilho ' + $('#luz-brilho').value + ' vel ' + $('#luz-vel').value + ' aleat ' + $('#luz-aleatoria').checked]);
    passos.push(['final avançadas', lista()]);
    for (const m of ['atuacao', 'rapid', 'zona', 'cor', 'tecla']) {
      $('#mostrar').value = m; $('#mostrar').dispatchEvent(new Event('change'));
      if (m === 'tecla') { passos.push(['final remapeadas', [...document.querySelectorAll('.tecla small.mudou')].map((s) => s.parentElement.querySelector('span').textContent).join(' ') || 'nenhuma']); continue; }
      const c = {}; document.querySelectorAll('.tecla').forEach((t) => { const v = t.querySelector('small')?.textContent ?? '(sem)'; c[v] = (c[v] || 0) + 1; });
      passos.push(['final ' + m, JSON.stringify(c)]);
    }
  } catch (e) { passos.push(['interrompido', e.message]); }
  clearInterval(vigia);
  return { passos, confirmados };
})()
