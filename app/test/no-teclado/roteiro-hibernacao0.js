// Resgate (29/11/2026): o teclado ficou com hibernação 1 s. Grava hibernação = 0 (comando visto o site enviar:
// 09 04 13 00 01 00 02 00 00) e relê. Tenta por até 90 s enquanto a pessoa aperta Shift para mantê-lo acordado.
(async () => {
  const K = await import('app://local/protocolo/k767.mjs');
  const { Transporte } = await import('app://local/protocolo/transporte.mjs');
  const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(' ');
  const passos = []; const cont = {};
  const lista = await navigator.hid.requestDevice({ filters: [{ vendorId: K.VID, productId: K.PID, usagePage: K.USAGE_PAGE, usage: K.USAGE }] });
  const dev = lista.find((d) => d.collections.some((c) => c.usagePage === K.USAGE_PAGE));
  if (!dev) return { erro: 'teclado não encontrado' };
  if (!dev.opened) await dev.open();
  const tr = new Transporte(dev, { tempoLimiteMs: 800, aoRegistrar: (t) => { cont[t] = (cont[t] || 0) + 1; }, aoMensagemEspontanea: () => {} });
  const lerHib = async () => K.interpretarFuncao('hibernacao', await tr.trocar(K.lerFuncao('hibernacao').msg, { tentativas: 1 }));
  const fim = Date.now() + 180000;
  let antes = null, gravou = false, depois = null;
  while (Date.now() < fim) {
    try {
      if (antes === null) { antes = await lerHib(); passos.push('lido antes: ' + antes); }
      if (antes === 0) { depois = 0; break; }
      if (!gravou) { await tr.trocar(K.gravarFuncao('hibernacao', 0).msg); gravou = true; passos.push('gravado 0'); }
      depois = await lerHib(); passos.push('lido depois: ' + depois);
      if (depois === 0) break;
    } catch (e) { passos.push('tentando de novo: ' + e.message); await new Promise((r) => setTimeout(r, 300)); }
  }
  tr.fechar?.();
  return { cont, antes, gravou, depois, passos: passos.slice(-15), bytesGravacao: hex(K.gravarFuncao('hibernacao', 0).msg).slice(0, 26) };
})()
