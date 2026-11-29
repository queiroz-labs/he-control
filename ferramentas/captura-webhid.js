// captura-webhid.js
// Registra (sem alterar) tudo o que o site oficial troca com o teclado via WebHID.
// Só OBSERVA: não envia nada por conta própria ao dispositivo.
// Uso: colar no console (F12) da página do driver e apertar Enter.
(() => {
  if (window.__capturaHID) { console.log('[captura] já está ativa.'); return; }

  const log = [];
  const t0 = performance.now();
  const vistos = new WeakSet();
  let marcaAtual = '(inicio)';

  const hex = (data) => {
    if (!data) return '';
    let u8;
    if (data instanceof ArrayBuffer) u8 = new Uint8Array(data);
    else if (ArrayBuffer.isView(data)) u8 = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    else return String(data);
    return Array.from(u8, b => b.toString(16).padStart(2, '0')).join(' ');
  };
  const id = (d) => d ? `${d.vendorId.toString(16).padStart(4, '0')}:${d.productId.toString(16).padStart(4, '0')}` : '?';

  const registrar = (tipo, dev, reportId, bytes, extra) => {
    const e = {
      hora: new Date().toISOString(),
      ms: Math.round(performance.now() - t0),
      marca: marcaAtual,
      tipo, dispositivo: id(dev),
      reportId: reportId === undefined ? '' : '0x' + Number(reportId).toString(16).padStart(2, '0'),
      bytes: bytes || '', ...(extra ? { extra } : {})
    };
    log.push(e);
    contador.textContent = `${log.length} registros`;
    const cor = tipo.startsWith('ENVIO') ? 'color:#e67e22' : 'color:#3498db';
    console.log(`%c[${e.ms}ms] ${tipo} ${e.dispositivo} id=${e.reportId} ${e.bytes}`, cor);
  };

  const ouvir = (dev) => {
    if (!dev || vistos.has(dev)) return;
    vistos.add(dev);
    const colecoes = (dev.collections || []).map(c =>
      `usagePage=0x${c.usagePage.toString(16)} usage=0x${c.usage.toString(16)} ` +
      `in=[${(c.inputReports || []).map(r => r.reportId)}] out=[${(c.outputReports || []).map(r => r.reportId)}] ` +
      `feat=[${(c.featureReports || []).map(r => r.reportId)}]`).join(' | ');
    registrar('DISPOSITIVO', dev, undefined, '', `${dev.productName} :: ${colecoes}`);
    dev.addEventListener('inputreport', ev => registrar('RECEBIDO inputreport', ev.device, ev.reportId, hex(ev.data)));
  };

  const P = HIDDevice.prototype;
  const orig = {
    sendReport: P.sendReport, sendFeatureReport: P.sendFeatureReport,
    receiveFeatureReport: P.receiveFeatureReport, open: P.open, close: P.close
  };
  P.sendReport = function (rid, data) { ouvir(this); registrar('ENVIO sendReport', this, rid, hex(data)); return orig.sendReport.call(this, rid, data); };
  P.sendFeatureReport = function (rid, data) { ouvir(this); registrar('ENVIO sendFeatureReport', this, rid, hex(data)); return orig.sendFeatureReport.call(this, rid, data); };
  P.receiveFeatureReport = async function (rid) {
    ouvir(this); registrar('PEDIDO receiveFeatureReport', this, rid, '');
    const r = await orig.receiveFeatureReport.call(this, rid);
    registrar('RESPOSTA receiveFeatureReport', this, rid, hex(r));
    return r;
  };
  P.open = function () { ouvir(this); registrar('ABRIR', this); return orig.open.call(this); };
  P.close = function () { registrar('FECHAR', this); return orig.close.call(this); };

  const H = Object.getPrototypeOf(navigator.hid);
  const oGet = H.getDevices, oReq = H.requestDevice;
  H.getDevices = async function () { const l = await oGet.call(this); l.forEach(ouvir); return l; };
  H.requestDevice = async function (o) { const l = await oReq.call(this, o); registrar('requestDevice', null, undefined, '', JSON.stringify(o)); l.forEach(ouvir); return l; };
  navigator.hid.getDevices().then(l => l.filter(d => d.opened).forEach(ouvir));

  // ---- Painel flutuante ----
  const painel = document.createElement('div');
  painel.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:2147483647;background:#1e1e1e;color:#fff;' +
    'font:13px sans-serif;padding:10px;border-radius:8px;box-shadow:0 2px 10px #0008;width:280px';
  painel.innerHTML = `
    <b>Captura WebHID</b> <span id="__cnt" style="float:right;opacity:.7">0 registros</span>
    <div style="margin:6px 0;opacity:.8">Marca atual: <i id="__marca">(inicio)</i></div>
    <input id="__txt" placeholder="ex.: rgb brilho 100 para 50" style="width:100%;box-sizing:border-box;padding:4px">
    <div style="display:flex;gap:4px;margin-top:6px">
      <button id="__m" style="flex:1">Marcar</button>
      <button id="__b" style="flex:1">Baixar log</button>
      <button id="__l" style="flex:1">Limpar</button>
    </div>`;
  document.body.appendChild(painel);
  const contador = painel.querySelector('#__cnt');
  const marcar = (txt) => {
    marcaAtual = txt || '(sem nome)';
    painel.querySelector('#__marca').textContent = marcaAtual;
    registrar('MARCA', null, undefined, '', marcaAtual);
  };
  const baixar = () => {
    const nome = 'captura-' + marcaAtual.replace(/[^\w\-]+/g, '_').slice(0, 40) + '-' + Date.now() + '.json';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(log, null, 1)], { type: 'application/json' }));
    a.download = nome; a.click();
  };
  painel.querySelector('#__m').onclick = () => { marcar(painel.querySelector('#__txt').value.trim()); painel.querySelector('#__txt').value = ''; };
  painel.querySelector('#__b').onclick = baixar;
  painel.querySelector('#__l').onclick = () => { log.length = 0; contador.textContent = '0 registros'; };

  window.__capturaHID = { log, marcar, baixar };
  console.log('%c[captura] Ativa. Use o painel no canto inferior direito.', 'color:#2ecc71;font-weight:bold');
})();
