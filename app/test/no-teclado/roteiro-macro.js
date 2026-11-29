// 4º teste (autorizado em 28/11/2026): macro "teste" (A↓ A↑ B↓ B↑, 1 ms) ligada ao F12, depois desfeita.
(async () => {
  const $ = (s) => document.querySelector(s);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const PERMITIDOS = ['Ler', 'Gravar a macro', 'Mudar a função', 'Apagar a macro'];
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
  const F12 = 0x0d;
  const naTela = (k) => { $('#mostrar').value = 'tecla'; $('#mostrar').dispatchEvent(new Event('change')); return document.querySelector(`.tecla[data-k="${k}"] small`)?.textContent; };
  try {
    $('#btn-conectar').click();
    for (let i = 0; i < 50 && $('#btn-ler').disabled; i++) await esperar(100);
    await fazer('ler', () => $('#btn-ler').click(), /lida/);
    $('[data-sub=macro]').click();
    $('#macro-nome').value = 'teste'; $('#macro-atraso').value = '1';
    $('#macro-gravar').click();
    for (const [t, c] of [['keydown', 'KeyA'], ['keyup', 'KeyA'], ['keydown', 'KeyB'], ['keyup', 'KeyB']]) { window.dispatchEvent(new KeyboardEvent(t, { code: c })); await esperar(30); }
    $('#macro-gravar').click();
    passos.push(['ações gravadas', $('#macro-acoes').textContent]);
    $('[data-sel=nenhuma]').click(); document.querySelector(`.tecla[data-k="${F12}"]`).click();
    await fazer('salvar macro + ligar F12', () => $('#macro-enviar').click(), /Macro salva/);
    passos.push(['  F12 na tela', naTela(F12)]);
    await fazer('reler (macro ligada)', () => $('#btn-ler').click(), /lida/);
    passos.push(['  F12 lido do teclado', naTela(F12)]);
    await fazer('apagar macro', () => $('#macro-apagar').click(), /Macro apagada/);
    passos.push(['  F12 na tela', naTela(F12)]);
    await fazer('reler tudo', () => $('#btn-ler').click(), /lida/);
    const dif = {};
    document.querySelectorAll('.tecla').forEach((t) => { const v = t.querySelector('small')?.textContent; const n = t.querySelector('span').textContent; if (v !== n) dif[n] = v; });
    passos.push(['final teclas diferentes do nome', JSON.stringify(dif)]);
  } catch (e) { passos.push(['interrompido', e.message]); }
  clearInterval(vigia);
  return { passos, confirmados };
})()
