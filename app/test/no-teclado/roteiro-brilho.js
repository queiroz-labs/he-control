// 2º teste (autorizado em 28/11/2026): brilho 12 -> 13 -> 12.
// Só confirma leituras e "Gravar iluminação"; qualquer outro comando é cancelado.
(async () => {
  const $ = (s) => document.querySelector(s);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const confirmados = [];
  const vigia = setInterval(() => {
    const d = $('#confirmar'); if (!d.open) return;
    const desc = $('#conf-desc').textContent;
    const ok = desc.startsWith('Ler') || desc.startsWith('Gravar iluminação');
    confirmados.push((ok ? 'OK ' : 'CANCELADO ') + desc + ' | ' + $('#conf-bytes').textContent.split('\n')[0]);
    (ok ? $('#conf-sim') : $('#conf-nao')).click();
  }, 50);
  const avisoApos = async (fn, re) => {
    $('#aviso').hidden = true; fn();
    for (let i = 0; i < 600; i++) { await esperar(100); const a = $('#aviso'); if (!a.hidden && re.test(a.textContent)) return a.textContent; if (!a.hidden && a.classList.contains('erro')) return 'ERRO: ' + a.textContent; }
    return 'sem resposta';
  };
  const passos = [];
  $('#btn-conectar').click();
  for (let i = 0; i < 50 && $('#btn-ler').disabled; i++) await esperar(100);
  passos.push(['ler', await avisoApos(() => $('#btn-ler').click(), /lida/)]);
  passos.push(['brilho antes', $('#luz-brilho').value]);
  if ($('#luz-brilho').value !== '12') { clearInterval(vigia); return { passos, parado: 'brilho inicial não era 12' }; }
  $('#luz-brilho').value = 13;
  passos.push(['gravar 13', await avisoApos(() => $('#luz-aplicar').click(), /aplicada/)]);
  await esperar(1500);
  $('#luz-brilho').value = 12;
  passos.push(['gravar 12', await avisoApos(() => $('#luz-aplicar').click(), /aplicada/)]);
  $('#luz-brilho').value = 0; // apaga o valor da tela para provar que a releitura vem do teclado
  passos.push(['reler', await avisoApos(() => $('#btn-ler').click(), /lida/)]);
  passos.push(['brilho relido', $('#luz-brilho').value, 'efeito', $('#luz-efeito').selectedOptions[0]?.text, 'cor', $('#luz-cor').value, 'vel', $('#luz-vel').value]);
  clearInterval(vigia);
  return { passos, confirmados };
})()
