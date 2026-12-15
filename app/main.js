// Processo principal: janela, acesso só ao teclado K767; internet só na verificação de atualizações pedida pela pessoa.
const { app, BrowserWindow, session, protocol, net, ipcMain, desktopCapturer, Tray, Menu, nativeImage, globalShortcut, powerMonitor } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const https = require('node:https');

const REPO = 'queiroz-labs/he-control';

// Modos de conexão do K767 (cabo, receptor 2.4G, Bluetooth): a mesma lista que a página usa.
const CONEXOES = require('./src/protocolo/conexoes.json');
const ehK767 = (d) => CONEXOES.some((c) => c.vid === d.vendorId && c.pid === d.productId);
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

  // ---- Teclado via Bluetooth: o Windows diz se está conectado e a bateria (nada é enviado ao teclado) ----
  const BT = CONEXOES.find((c) => c.modo === 'bluetooth');
  const scriptBt = path.join(__dirname, 'audio', 'bluetooth.ps1').replace('app.asar', 'app.asar.unpacked');
  const h4 = (n) => n.toString(16).padStart(4, '0').toUpperCase();
  ipcMain.handle('teclado:bluetooth', () => new Promise((ok) => {
    if (!BT) return ok({ presente: false });
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptBt, h4(BT.vid), h4(BT.pid)],
      { windowsHide: true, timeout: 15000 }, (e, out) => {
        try { ok(e ? { presente: false } : JSON.parse(out.trim())); } catch { ok({ presente: false }); }
      });
  }));
  ipcMain.handle('audio:alternarMudo', async (_e, id) => {
    if (!/^\{[\d.]+\}\.\{[0-9a-fA-F-]{36}\}$/.test(id)) throw new Error('id de dispositivo inválido');
    return (await ps(['alternar', id])) === 'mudo';
  });
  ipcMain.handle('audio:definir', async (_e, id, volume, mudo) => {
    if (!/^\{[\d.]+\}\.\{[0-9a-fA-F-]{36}\}$/.test(id)) throw new Error('id de dispositivo inválido');
    return ps(['definir', id, volume == null ? 'nada' : String(Math.max(0, Math.min(100, Math.round(volume)))), mudo == null ? 'nada' : (mudo ? '1' : '0')]);
  });

  const pastaApo = () => {
    for (const p of [path.join(process.env.ProgramFiles || 'C:\\Program Files', 'EqualizerAPO')]) if (fs.existsSync(path.join(p, 'config'))) return p;
    return null;
  };
  // Um só nome para o arquivo do app: antes o teste procurava "redragon-controle.txt" mas gravava "he-control.txt",
  // e cada gravação acrescentava outro "Include:" no config.txt.
  const ARQ_APO = 'he-control.txt';
  const { tirarExemplo } = require('./src/headset/apo-config.cjs');
  const temInclude = (txt) => new RegExp(`^\\s*Include:\\s*${ARQ_APO.replace('.', '\\.')}\\s*$`, 'mi').test(txt);
  ipcMain.handle('apo:estado', () => {
    const p = pastaApo(); if (!p) return { instalado: false };
    const cfg = path.join(p, 'config', 'config.txt');
    const txt = fs.existsSync(cfg) ? fs.readFileSync(cfg, 'utf8') : '';
    return { instalado: true, pasta: p, incluido: temInclude(txt) };
  });
  ipcMain.handle('apo:gravar', (_e, texto) => {
    const p = pastaApo(); if (!p) throw new Error('Equalizer APO não está instalado.');
    if (typeof texto !== 'string' || texto.length > 4000 || !texto.startsWith('# Gerado pelo HE Control')) throw new Error('configuração inválida');
    const dir = path.join(p, 'config');
    fs.writeFileSync(path.join(dir, ARQ_APO), texto, 'utf8');
    const cfg = path.join(dir, 'config.txt');
    const atual = fs.existsSync(cfg) ? fs.readFileSync(cfg, 'utf8') : '';
    let novo = tirarExemplo(atual).replace(/^(\r?\n)+/, '');
    if (!temInclude(novo)) novo += `${novo && !novo.endsWith('\n') ? '\r\n' : ''}Include: ${ARQ_APO}\r\n`;
    if (novo !== atual) {
      if (atual && !fs.existsSync(cfg + '.antes-redragon')) fs.writeFileSync(cfg + '.antes-redragon', atual, 'utf8');   // backup único
      fs.writeFileSync(cfg, novo, 'utf8');
    }
    return true;
  });
  const { shell } = require('electron');
  // Abrir com o Windows (login do usuário). Na versão portátil, aponta para o .exe portátil, não para a pasta temporária.
  const exeReal = () => process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  ipcMain.handle('inicio:ler', () => ({
    ligado: app.getLoginItemSettings({ path: exeReal(), args: ['--minimizado'] }).openAtLogin,
    disponivel: app.isPackaged,
  }));
  ipcMain.handle('inicio:definir', (_e, ligado) => {
    if (!app.isPackaged) throw new Error('Disponível só na versão instalada ou portátil.');
    app.setLoginItemSettings({ openAtLogin: !!ligado, path: exeReal(), args: ['--minimizado'] });
    return app.getLoginItemSettings({ path: exeReal(), args: ['--minimizado'] }).openAtLogin;
  });

  // Atualizações: só quando a pessoa clica em "Verificar". Uma única consulta à API pública do GitHub,
  // sem dados pessoais (o resto do app continua sem internet).
  const maior = (a, b) => {
    const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
    return false;
  };
  const nomeModo = () => modos.lista.find((m) => m.id === modos.ativo)?.nome;
  let textoBandeja = '';
  const dicaBandeja = () => bandeja?.setToolTip(['HE Control' + (nomeModo() ? ` · Modo ${nomeModo()}` : ''), textoBandeja].filter(Boolean).join('\n').slice(0, 120));
  ipcMain.handle('bandeja:status', (_e, texto) => { textoBandeja = String(texto ?? '').slice(0, 80); dicaBandeja(); });
  ipcMain.handle('modos:registrar', (_e, lista) => {
    modos.lista = (Array.isArray(lista) ? lista : []).slice(0, 12)
      .filter((m) => /^[a-z0-9-]{1,20}$/.test(m?.id)).map((m) => ({ id: m.id, nome: String(m.nome).slice(0, 40) }));
    menuBandeja();
  });
  ipcMain.handle('modos:ativo', (_e, id) => { modos.ativo = modos.lista.some((m) => m.id === id) ? id : null; menuBandeja(); dicaBandeja(); });
  ipcMain.handle('janela:mostrar', () => mostrarJanela());

  // ---- Dados da pessoa: regras da troca automática e "Meus modos" (JSON em userData) ----
  const ARQS_DADOS = { automatico: 'automatico.json', 'modos-meus': 'modos-meus.json', originais: 'originais-por-modelo.json' };
  ipcMain.handle('dados:ler', (_e, nome) => {
    const a = ARQS_DADOS[nome]; if (!a) throw new Error('arquivo desconhecido');
    try { return JSON.parse(fs.readFileSync(path.join(dados(), a), 'utf8')); } catch { return null; }
  });
  ipcMain.handle('dados:salvar', (_e, nome, obj) => {
    const a = ARQS_DADOS[nome]; if (!a) throw new Error('arquivo desconhecido');
    const txt = JSON.stringify(obj, null, 2); if (txt.length > 200000) throw new Error('dados grandes demais');
    fs.writeFileSync(path.join(dados(), a), txt, 'utf8');
  });

  // ---- Tecla do microfone: a Home do teclado é gravada como F24 e o app escuta F24 em qualquer programa ----
  ipcMain.handle('mic:atalho', (_e, ligar) => {
    globalShortcut.unregister('F24');
    if (!ligar) return false;
    return globalShortcut.register('F24', () => paraJanela('mic:alternar'));
  });

  // ---- Troca automática: programas abertos (tasklist a cada 3 s) e programa em foco (foco.ps1) ----
  const vigia = { timer: null, foco: null, ps: null, abertos: [], ultimo: '' };
  const listarProgramas = () => new Promise((ok) => execFile('tasklist', ['/fo', 'csv', '/nh'], { windowsHide: true, timeout: 10000 }, (e, out) => {
    ok(e ? [] : [...new Set(out.split(/\r?\n/).map((l) => l.split('","')[0].replace(/^"/, '')).filter((n) => /\.exe$/i.test(n)))]);
  }));
  const avisar = () => {
    const txt = JSON.stringify([vigia.abertos, vigia.foco]);
    if (txt !== vigia.ultimo) { vigia.ultimo = txt; paraJanela('programas', { abertos: vigia.abertos, foco: vigia.foco }); }
  };
  ipcMain.handle('programas:abertos', () => listarProgramas());
  ipcMain.handle('auto:vigiar', (_e, ligar) => {
    clearInterval(vigia.timer); vigia.timer = null; vigia.ps?.kill(); vigia.ps = null; vigia.ultimo = '';
    if (!ligar) return;
    const ler = async () => { vigia.abertos = await listarProgramas(); avisar(); };
    ler(); vigia.timer = setInterval(ler, 3000);
    const script = path.join(__dirname, 'audio', 'foco.ps1').replace('app.asar', 'app.asar.unpacked');
    vigia.ps = require('node:child_process').spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true });
    let resto = '';
    vigia.ps.stdout.on('data', (d) => {
      const linhas = (resto + d).split(/\r?\n/); resto = linhas.pop();
      const ult = linhas.filter(Boolean).pop(); if (ult) { vigia.foco = ult.trim(); avisar(); }
    });
    vigia.ps.on('exit', () => { vigia.ps = null; });
  });
  const pararVigia = () => { clearInterval(vigia.timer); vigia.timer = null; vigia.ps?.kill(); vigia.ps = null; };
  app.on('before-quit', pararVigia);
  app.on('will-quit', () => { globalShortcut.unregisterAll(); pararVigia(); });
  ipcMain.handle('app:versao', () => app.getVersion());
  ipcMain.handle('atualizacao:verificar', () => new Promise((ok, erro) => {
    const req = https.get({
      host: 'api.github.com', path: `/repos/${REPO}/releases/latest`,
      headers: { 'User-Agent': 'HE-Control', Accept: 'application/vnd.github+json' }, timeout: 10000,
    }, (res) => {
      let corpo = ''; res.setEncoding('utf8');
      res.on('data', (c) => { corpo += c; if (corpo.length > 2e6) req.destroy(); });
      res.on('end', () => {
        if (res.statusCode === 404) return ok({ atual: app.getVersion(), ultima: null, nova: false });
        if (res.statusCode !== 200) return erro(new Error(`GitHub respondeu ${res.statusCode}`));
        try {
          const r = JSON.parse(corpo); const ultima = String(r.tag_name || '').replace(/^v/, '');
          ok({ atual: app.getVersion(), ultima, nova: maior(ultima, app.getVersion()), pagina: r.html_url, data: r.published_at, notas: String(r.body || '').slice(0, 2000) });
        } catch (e) { erro(e); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('sem resposta do GitHub')));
    req.on('error', (e) => erro(new Error('Não foi possível consultar o GitHub: ' + e.message)));
  }));
  ipcMain.handle('atualizacao:abrir', (_e, url) => {
    const { shell } = require('electron');
    if (typeof url === 'string' && url.startsWith(`https://github.com/${REPO}/`)) return shell.openExternal(url);
    return shell.openExternal(`https://github.com/${REPO}/releases/latest`);
  });

  ipcMain.handle('abrir', (_e, oque) => {
    if (oque === 'som') return execFile('control.exe', ['mmsys.cpl', 'sounds']);
    if (oque === 'som-espacial') return shell.openExternal('ms-settings:sound');
    if (oque === 'apo-site') return shell.openExternal('https://sourceforge.net/projects/equalizerapo/');
    // O Configurator pede administrador (por isso Start-Process) e só acha o Qt com QT_PLUGIN_PATH apontando para a pasta "qt"
    if (oque === 'apo-configurador' && pastaApo()) {
      const p = pastaApo();
      return execFile('powershell.exe', ['-NoProfile', '-Command', 'Start-Process -FilePath $env:HEC_EXE -WorkingDirectory $env:HEC_DIR'],
        { windowsHide: true, env: { ...process.env, QT_PLUGIN_PATH: path.join(p, 'qt'), HEC_EXE: path.join(p, 'DeviceSelector.exe'), HEC_DIR: p } });
    }
  });

  ipcMain.handle('log:anexar', (_e, linhas) => fs.appendFileSync(path.join(dados(), 'registro-comunicacao.txt'), linhas, 'utf8'));
  ipcMain.handle('pasta:dados', () => dados());

  // Histórico da bateria com o contexto de cada leitura (ociosoS: segundos sem teclado/mouse no Windows)
  const COLUNAS_BATERIA = ['data', 'pct', 'carregando', 'conexao', 'modo', 'pollingHz', 'efeito', 'brilho', 'economia', 'hibernacaoS', 'mural', 'programa', 'ociosoS'];
  ipcMain.handle('bateria:registrar', (_e, l) => {
    const arq = path.join(dados(), 'bateria.csv');
    const v = { ...l, data: new Date().toISOString(), ociosoS: powerMonitor.getSystemIdleTime() };
    const linha = COLUNAS_BATERIA.map((c) => String(v[c] ?? '').replace(/[,\r\n]/g, ' ')).join(',') + '\n';
    if (!fs.existsSync(arq)) fs.writeFileSync(arq, COLUNAS_BATERIA.join(',') + '\n', 'utf8');
    fs.appendFileSync(arq, linha, 'utf8');
  });
}

// Bandeja do sistema: fechar a janela só a esconde; o app continua ativo até "Sair".
let janela = null, bandeja = null, saindo = false;
/** Avisa a página, se a janela ainda existir (ao sair, o vigia de programas ainda pode mandar um aviso). */
const paraJanela = (canal, ...args) => { if (janela && !janela.isDestroyed() && !janela.webContents.isDestroyed()) janela.webContents.send(canal, ...args); };
app.on('before-quit', () => { saindo = true; });
function mostrarJanela() {
  if (!janela) return;
  if (janela.isMinimized()) janela.restore();
  janela.show(); janela.focus();
}
// Modos prontos no menu da bandeja: a página registra a lista e diz qual está ativo.
const modos = { lista: [], ativo: null };
function menuBandeja() {
  if (!bandeja) return;
  const itens = modos.lista.map((m) => ({
    label: m.nome, type: 'radio', checked: m.id === modos.ativo,
    click: () => paraJanela('modo:aplicar', m.id),
  }));
  bandeja.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir HE Control', click: mostrarJanela },
    ...(itens.length ? [{ type: 'separator' }, { label: 'Modo', submenu: itens }] : []),
    { type: 'separator' },
    { label: 'Sair', click: () => app.quit() },
  ]));
}
function criarBandeja() {
  const icone = nativeImage.createFromPath(path.join(PASTA_SRC, 'icone.png')).resize({ width: 32, height: 32, quality: 'best' });
  bandeja = new Tray(icone);
  bandeja.setToolTip('HE Control');
  menuBandeja();
  bandeja.on('click', mostrarJanela);
}

function criarJanela() {
  const ses = session.defaultSession;

  // Sem internet: só arquivos do próprio app.
  ses.webRequest.onBeforeRequest((det, cb) => cb({ cancel: !/^(app|file|devtools|chrome-extension):/.test(det.url) }));

  // WebHID: só o K767 (nos modos de conexoes.json).
  ses.setPermissionCheckHandler((_wc, perm) => perm === 'hid' || perm === 'media');

  // Modo música: o som do PC (loopback do Windows) vai só para a análise de frequências dentro do app.
  // O vídeo pedido junto é descartado na hora pela página; nada sai do computador.
  ses.setDisplayMediaRequestHandler((_req, responder) => {
    desktopCapturer.getSources({ types: ['screen'] })
      .then((fontes) => responder(fontes.length ? { video: fontes[0], audio: 'loopback' } : {}))
      .catch(() => responder({}));
  });
  ses.setDevicePermissionHandler((d) => d.deviceType === 'hid' && ehK767(d.device));
  ses.on('select-hid-device', (ev, det, escolher) => {
    ev.preventDefault();
    // a página escolhe o melhor modo depois (cabo → 2.4G → Bluetooth); aqui basta liberar um K767
    const d = det.deviceList.find(ehK767);
    escolher(d ? d.deviceId : '');
  });

  const win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 1100, minHeight: 720,
    title: 'HE Control', backgroundColor: '#15161a', autoHideMenuBar: true, icon: path.join(__dirname, 'src', 'icone.png'),
    show: !process.argv.includes('--minimizado'),   // iniciado com o Windows: fica só na bandeja
    // backgroundThrottling desligado: o Mural e o modo música continuam fluidos com a janela escondida.
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  janela = win;
  win.on('close', (e) => {
    if (saindo || process.env.REDRAGON_FOTO) return;
    e.preventDefault(); win.hide();
  });
  win.on('query-session-end', () => { saindo = true; });   // desligar/reiniciar o Windows não é bloqueado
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
// Uma única instância (duas disputariam o teclado): abrir de novo só mostra a janela que está na bandeja.
const unica = !!process.env.REDRAGON_FOTO || app.requestSingleInstanceLock();
if (!unica) app.quit();
else { app.on('second-instance', mostrarJanela); migrarDadosAntigos(); }

app.whenReady().then(() => {
  if (!unica) return;
  protocol.handle('app', (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname);
    const arq = path.normalize(path.join(PASTA_SRC, rel));
    if (!arq.startsWith(PASTA_SRC)) return new Response('proibido', { status: 403 });
    return net.fetch(pathToFileURL(arq).toString());
  });
  registrarIPC();
  criarJanela();
  if (!process.env.REDRAGON_FOTO) criarBandeja();
});

app.on('window-all-closed', () => app.quit());
