// Processo principal: janela, acesso só ao teclado K767 e nada de internet.
const { app, BrowserWindow, session, protocol, net, ipcMain, desktopCapturer } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const VID = 0x372e, PID = 0x106c;
const PASTA_SRC = path.join(__dirname, 'src');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

const dados = () => app.getPath('userData');
const pastaPerfis = () => { const p = path.join(dados(), 'perfis'); fs.mkdirSync(p, { recursive: true }); return p; };
const nomeSeguro = (n) => String(n).replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 40);

function registrarIPC() {
  ipcMain.handle('perfis:listar', () =>
    fs.readdirSync(pastaPerfis()).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort());
  ipcMain.handle('perfis:ler', (_e, nome) =>
    JSON.parse(fs.readFileSync(path.join(pastaPerfis(), nomeSeguro(nome) + '.json'), 'utf8')));
  ipcMain.handle('perfis:salvar', (_e, nome, conteudo) => {
    const n = nomeSeguro(nome); if (!n) throw new Error('Nome inválido');
    fs.writeFileSync(path.join(pastaPerfis(), n + '.json'), JSON.stringify(conteudo, null, 2), 'utf8');
    return n;
  });
  ipcMain.handle('perfis:apagar', (_e, nome) => fs.rmSync(path.join(pastaPerfis(), nomeSeguro(nome) + '.json'), { force: true }));

  const arqConf = () => path.join(dados(), 'comandos-confirmados.json');
  ipcMain.handle('confirmados:ler', () => { try { return JSON.parse(fs.readFileSync(arqConf(), 'utf8')); } catch { return {}; } });
  ipcMain.handle('confirmados:salvar', (_e, obj) => fs.writeFileSync(arqConf(), JSON.stringify(obj, null, 2), 'utf8'));

  // ---- Headset: áudio do Windows e Equalizer APO ----
  const { execFile } = require('node:child_process');
  const scriptAudio = path.join(__dirname, 'audio', 'audio.ps1').replace('app.asar', 'app.asar.unpacked');
  const ps = (args) => new Promise((ok, erro) => execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptAudio, ...args],
    { windowsHide: true, timeout: 20000 }, (e, out, err) => (e ? erro(new Error(err || e.message)) : ok(out.trim()))));
  ipcMain.handle('audio:listar', async () => JSON.parse((await ps(['listar'])) || '[]'));
  ipcMain.handle('audio:definir', async (_e, id, volume, mudo) => {
    if (!/^\{[\d.]+\}\.\{[0-9a-fA-F-]{36}\}$/.test(id)) throw new Error('id de dispositivo inválido');
    return ps(['definir', id, volume == null ? 'nada' : String(Math.max(0, Math.min(100, Math.round(volume)))), mudo == null ? 'nada' : (mudo ? '1' : '0')]);
  });

  const pastaApo = () => {
    for (const p of [path.join(process.env.ProgramFiles || 'C:\\Program Files', 'EqualizerAPO')]) if (fs.existsSync(path.join(p, 'config'))) return p;
    return null;
  };
  ipcMain.handle('apo:estado', () => {
    const p = pastaApo(); if (!p) return { instalado: false };
    const cfg = path.join(p, 'config', 'config.txt');
    const txt = fs.existsSync(cfg) ? fs.readFileSync(cfg, 'utf8') : '';
    return { instalado: true, pasta: p, incluido: /^\s*Include:\s*redragon-controle\.txt\s*$/mi.test(txt) };
  });
  ipcMain.handle('apo:gravar', (_e, texto) => {
    const p = pastaApo(); if (!p) throw new Error('Equalizer APO não está instalado.');
    if (typeof texto !== 'string' || texto.length > 4000 || !texto.startsWith('# Gerado pelo HE Control')) throw new Error('configuração inválida');
    const dir = path.join(p, 'config');
    fs.writeFileSync(path.join(dir, 'he-control.txt'), texto, 'utf8');
    const cfg = path.join(dir, 'config.txt');
    const atual = fs.existsSync(cfg) ? fs.readFileSync(cfg, 'utf8') : '';
    if (!/^\s*Include:\s*redragon-controle\.txt\s*$/mi.test(atual)) {
      if (atual && !fs.existsSync(cfg + '.antes-redragon')) fs.writeFileSync(cfg + '.antes-redragon', atual, 'utf8');   // backup único
      fs.appendFileSync(cfg, `${atual && !atual.endsWith('\n') ? '\r\n' : ''}Include: he-control.txt\r\n`, 'utf8');
    }
    return true;
  });
  const { shell } = require('electron');
  ipcMain.handle('abrir', (_e, oque) => {
    if (oque === 'som') return execFile('control.exe', ['mmsys.cpl', 'sounds']);
    if (oque === 'som-espacial') return shell.openExternal('ms-settings:sound');
    if (oque === 'apo-site') return shell.openExternal('https://sourceforge.net/projects/equalizerapo/');
    if (oque === 'apo-configurador' && pastaApo()) return execFile(path.join(pastaApo(), 'DeviceSelector.exe'));
  });

  ipcMain.handle('log:anexar', (_e, linhas) => fs.appendFileSync(path.join(dados(), 'registro-comunicacao.txt'), linhas, 'utf8'));
  ipcMain.handle('pasta:dados', () => dados());
}

function criarJanela() {
  const ses = session.defaultSession;

  // Sem internet: só arquivos do próprio app.
  ses.webRequest.onBeforeRequest((det, cb) => cb({ cancel: !/^(app|file|devtools|chrome-extension):/.test(det.url) }));

  // WebHID: só o receptor do K767.
  ses.setPermissionCheckHandler((_wc, perm) => perm === 'hid' || perm === 'media');

  // Modo música: o som do PC (loopback do Windows) vai só para a análise de frequências dentro do app.
  // O vídeo pedido junto é descartado na hora pela página; nada sai do computador.
  ses.setDisplayMediaRequestHandler((_req, responder) => {
    desktopCapturer.getSources({ types: ['screen'] })
      .then((fontes) => responder(fontes.length ? { video: fontes[0], audio: 'loopback' } : {}))
      .catch(() => responder({}));
  });
  ses.setDevicePermissionHandler((d) => d.deviceType === 'hid' && d.device.vendorId === VID && d.device.productId === PID);
  ses.on('select-hid-device', (ev, det, escolher) => {
    ev.preventDefault();
    const d = det.deviceList.find((x) => x.vendorId === VID && x.productId === PID);
    escolher(d ? d.deviceId : '');
  });

  const win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 1100, minHeight: 720,
    title: 'HE Control', backgroundColor: '#15161a', autoHideMenuBar: true, icon: path.join(__dirname, 'src', 'icone.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadURL('app://local/index.html');

  // Modo de teste (desenvolvimento): REDRAGON_FOTO=arquivo.png salva a tela e fecha. Não fala com o teclado.
  const foto = process.env.REDRAGON_FOTO;
  if (foto) {
    win.webContents.on('console-message', (e) => console.log(`[console ${e.level}] ${e.message} (${e.sourceId}:${e.lineNumber})`));
    win.webContents.on('did-finish-load', () => setTimeout(async () => {
      if (process.env.REDRAGON_JS) {
        const r = await win.webContents.executeJavaScript(process.env.REDRAGON_JS, true).catch((e) => 'JS erro ' + e);
        if (process.env.REDRAGON_SAIDA) fs.writeFileSync(process.env.REDRAGON_SAIDA, typeof r === 'string' ? r : JSON.stringify(r, null, 1));
      }
      await new Promise((r) => setTimeout(r, 400));
      fs.writeFileSync(foto, (await win.webContents.capturePage()).toPNG());
      console.log('foto salva em', foto); app.quit();
    }, 1200));
  }
}

// Dados da versão anterior (quando o app se chamava "Redragon Controle"): copia uma vez para a pasta nova.
function migrarDadosAntigos() {
  try {
    const novo = app.getPath('userData');
    const antigo = path.join(path.dirname(novo), 'Redragon Controle');
    const marca = path.join(novo, '.migrado');
    if (fs.existsSync(marca) || !fs.existsSync(antigo)) return;
    fs.mkdirSync(novo, { recursive: true });
    for (const nome of ['perfis', 'comandos-confirmados.json', 'Local Storage']) {
      const de = path.join(antigo, nome), para = path.join(novo, nome);
      if (fs.existsSync(de) && !fs.existsSync(para)) fs.cpSync(de, para, { recursive: true });
    }
    fs.writeFileSync(marca, new Date().toISOString());
  } catch (e) { console.error('migração', e); }
}
migrarDadosAntigos();

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname);
    const arq = path.normalize(path.join(PASTA_SRC, rel));
    if (!arq.startsWith(PASTA_SRC)) return new Response('proibido', { status: 403 });
    return net.fetch(pathToFileURL(arq).toString());
  });
  registrarIPC();
  criarJanela();
});

app.on('window-all-closed', () => app.quit());
