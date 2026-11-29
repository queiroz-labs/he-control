// 3º teste (autorizado em 28/11/2026): atuação, Rapid Trigger, remap e SOCD, cada um desfeito em seguida.
(async () => {
  const $ = (s) => document.querySelector(s);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const PERMITIDOS = ['Ler', 'Gravar o ponto', 'Gravar o Rapid', 'Mudar a função', 'Criar SOCD', 'Apagar a função avançada'];
  const confirmados = [];
  const vigia = setInterval(() => {
    const d = $('#confirmar'); if (!d.open) return;
    const desc = $('#conf-desc').textContent; const ok = PERMITIDOS.some((p) => desc.startsWith(p));
    confirmados.push((ok ? 'OK ' : 'CANCELADO ') + desc + ' | ' + $('#conf-bytes').textContent.split('\n')[0]);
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
  const selecionar = (...ks) => { $('[data-sel=nenhuma]').click(); for (const k of ks) document.querySelector(`.tecla[data-k="${k}"]`).click(); };
  const valor = (modo, k) => { $('#mostrar').value = modo; $('#mostrar').dispatchEvent(new Event('change')); return document.querySelector(`.tecla[data-k="${k}"] small`)?.textContent; };
  const W = 0x1e, A = 0x2b, D = 0x2d, CAPS = 0x2a;
  try {
    $('#btn-conectar').click();
    for (let i = 0; i < 50 && $('#btn-ler').disabled; i++) await esperar(100);
    await fazer('ler', () => $('#btn-ler').click(), /lida/);

    $('[data-sub=mag]').click();
    selecionar(W); $('#mag-atuacao').value = '0.995';
    await fazer('W 0,995', () => $('#mag-aplicar-atuacao').click(), /acionamento aplicado/); passos.push(['  W na tela', valor('atuacao', W)]);
    $('#mag-atuacao').value = '1';
    await fazer('W 1,000', () => $('#mag-aplicar-atuacao').click(), /acionamento aplicado/); passos.push(['  W na tela', valor('atuacao', W)]);

    selecionar(A); $('#rt-ligado').checked = true; $('#rt-press').value = '0.005'; $('#rt-solta').value = '0.005';
    await fazer('RT A ligar', () => $('#rt-aplicar').click(), /Rapid Trigger aplicado/); passos.push(['  A na tela', valor('rapid', A)]);
    $('#rt-ligado').checked = false;
    await fazer('RT A desligar', () => $('#rt-aplicar').click(), /Rapid Trigger aplicado/); passos.push(['  A na tela', valor('rapid', A)]);

    $('[data-sub=remap]').click(); selecionar(CAPS);
    const op = [...$('#remap-alvo').options].find((o) => o.text === 'L-Ctrl'); $('#remap-alvo').value = op.value;
    await fazer('Caps -> L-Ctrl', () => $('#remap-aplicar').click(), /remapeada/); passos.push(['  Caps na tela', valor('tecla', CAPS)]);
    await fazer('Caps restaurar', () => $('#remap-restaurar').click(), /restaurada/); passos.push(['  Caps na tela', valor('tecla', CAPS)]);

    $('[data-sub=socd]').click(); selecionar(A, D);
    await fazer('SOCD A+D criar', () => $('#socd-criar').click(), /SOCD criado/); passos.push(['  lista', $('#socd-lista').textContent]);
    for (let i = 0; i < 3; i++) {
      const b = $('#socd-lista button'); if (!b) break;
      b.click(); await esperar(2500); passos.push(['  apagar ' + (i + 1), $('#socd-lista').textContent]);
    }
    $('#luz-brilho').value = 0;
    await fazer('reler tudo', () => $('#btn-ler').click(), /lida/);
    for (const m of ['atuacao', 'rapid', 'tecla']) {
      const cont = {}; $('#mostrar').value = m; $('#mostrar').dispatchEvent(new Event('change'));
      document.querySelectorAll('.tecla').forEach((t) => { const v = t.querySelector('small')?.textContent; const n = t.querySelector('span').textContent; if (m === 'tecla') { if (v !== n) cont[n] = v; } else cont[v] = (cont[v] || 0) + 1; });
      passos.push(['final ' + m, JSON.stringify(cont)]);
    }
    passos.push(['final socd', $('#socd-lista').textContent], ['final brilho', $('#luz-brilho').value]);
  } catch (e) { passos.push(['interrompido', e.message]); }
  clearInterval(vigia);
  return { passos, confirmados };
})()
