// Autorizado em 29/11/2026: testar no teclado o que veio da captura F (macros, mídia/combinação na Fn1, DKS contínuo, 8000 Hz) e desfazer.
(async () => {
  const $ = (s) => document.querySelector(s);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const PERMITIDOS = ['Ler', 'Gravar a macro', 'Apagar a macro', 'Mudar a função', 'Gravar uma tecla avançada', 'Apagar a função avançada', 'Mudar a taxa'];
  const confirmados = [];
  const vigia = setInterval(() => {
    const d = $('#confirmar'); if (!d.open) return;
    const desc = $('#conf-desc').textContent; const ok = PERMITIDOS.some((p) => desc.startsWith(p));
    confirmados.push((ok ? 'OK ' : 'CANCELADO ') + desc + ' | ' + $('#conf-bytes').textContent.split('\n')[0].slice(0, 70));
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
  const tecla = (code, solta) => window.dispatchEvent(new KeyboardEvent(solta ? 'keyup' : 'keydown', { code, bubbles: true }));
  const gravar = (seq) => { $('#macro-limpar').click(); $('#macro-gravar').click(); for (const [c, s] of seq) tecla(c, s); $('#macro-gravar').click(); };
  const nomeNaTela = (k) => { $('#mostrar').value = 'tecla'; $('#mostrar').dispatchEvent(new Event('change')); return document.querySelector(`.tecla[data-k="${k}"] small`)?.textContent; };
  const G = 47;
  try {
    $('#btn-conectar').click();
    for (let i = 0; i < 50 && $('#btn-ler').disabled; i++) await esperar(100);
    await fazer('ler', () => $('#btn-ler').click(), /lida/);

    // 1. duas macros, ligar a 2ª à G com 3 repetições, desfazer
    $('[data-sub=macro]').click();
    document.querySelector('#macro-lista .item').click();
    $('#macro-nome').value = 'Copiar URL atual'; $('#macro-nome').dispatchEvent(new Event('input'));
    gravar([['ControlLeft'], ['KeyL'], ['KeyL', 1], ['ControlLeft', 1], ['ControlLeft'], ['KeyC'], ['KeyC', 1], ['ControlLeft', 1]]);
    $('#macro-nova').click(); $('#macro-nome').value = 'Eliminar linha atual'; $('#macro-nome').dispatchEvent(new Event('input'));
    gravar([['Home'], ['Home', 1], ['ShiftLeft'], ['End'], ['End', 1], ['ShiftLeft', 1], ['Backspace'], ['Backspace', 1]]);
    passos.push(['  lista', $('#macro-lista').textContent + ' | ' + $('#macro-espaco').textContent]);
    await fazer('gravar 2 macros', () => $('#macro-salvar-teclado').click(), /gravada/);
    sel(G); $('#macro-modo').value = '1'; $('#macro-vezes').value = '3';
    await fazer('ligar macro 2 à G ×3', () => $('#macro-ligar').click(), /ligada/); passos.push(['  G', nomeNaTela(G)]);
    await fazer('apagar macro 2 (G volta)', () => $('#macro-apagar').click(), /Macro apagada/); passos.push(['  G', nomeNaTela(G)]);
    document.querySelector('#macro-lista .item').click();
    await fazer('apagar macro 1', () => $('#macro-apagar').click(), /Macro apagada/); passos.push(['  lista', $('#macro-lista').textContent]);

    // 2. Fn1: Play/Pause e combinação Ctrl+Shift+A na G, depois restaurar
    $('[data-sub=remap]').click(); sel(G); $('#remap-camada').value = '2';
    alvo('remap-alvo', 'Play/Pause');
    await fazer('Fn1 G -> Play/Pause', () => $('#remap-aplicar').click(), /remapeada/);
    document.querySelectorAll('[data-mod]').forEach((c) => (c.checked = ['1', '2'].includes(c.dataset.mod)));
    alvo('combo-k1', 'A'); $('#combo-k2').value = '0';
    await fazer('Fn1 G -> Ctrl+Shift+A', () => $('#combo-aplicar').click(), /Combinação aplicada/); passos.push(['  ', $('#remap-atual').textContent]);
    await fazer('Fn1 G restaurar', () => $('#remap-restaurar').click(), /restaurada/);
    document.querySelectorAll('[data-mod]').forEach((c) => (c.checked = false)); $('#remap-camada').value = '0';

    // 3. DKS contínuo
    $('[data-sub=socd]').click(); sel(G); $('#av-tipo').value = 'dks'; $('#av-tipo').dispatchEvent(new Event('change'));
    alvo('av-dks-c0', '1'); $('#av-dks-modo0').value = 'todo'; alvo('av-dks-c1', '2'); $('#av-dks-modo1').value = 'fundo';
    await fazer('DKS contínuo na G', () => $('#av-criar').click(), /criada/); passos.push(['  lista', $('#socd-lista').textContent]);
    await fazer('DKS apagar', () => $('#socd-lista button').click(), /apagada/);

    // 4. taxa de retorno
    $('[data-sub=funcoes]').click();
    $('#fn-polling').value = '4'; await fazer('8000 Hz', () => $('#fn-aplicar').click(), /aplicadas/); await esperar(3000);
    $('#fn-polling').value = '6'; await fazer('2000 Hz', () => $('#fn-aplicar').click(), /aplicadas/); await esperar(3000);

    // conferência final
    await fazer('reler tudo', () => $('#btn-ler').click(), /lida/);
    passos.push(['final avançadas', $('#socd-lista').textContent]);
    passos.push(['final polling', $('#fn-polling').selectedOptions[0]?.text + ' perfil ' + $('#fn-perfil').selectedOptions[0]?.text]);
    $('#mostrar').value = 'tecla'; $('#mostrar').dispatchEvent(new Event('change'));
    passos.push(['final remapeadas', [...document.querySelectorAll('.tecla small.mudou')].map((s) => s.parentElement.querySelector('span').textContent).join(' ') || 'nenhuma']);
    passos.push(['final luz', $('#luz-efeito').selectedOptions[0]?.text + ' brilho ' + $('#luz-brilho').value]);
  } catch (e) { passos.push(['interrompido', e.message]); }
  clearInterval(vigia);
  return { passos, confirmados };
})()
