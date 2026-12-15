const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sistema', {
  perfis: {
    listar: () => ipcRenderer.invoke('perfis:listar'),
    ler: (nome) => ipcRenderer.invoke('perfis:ler', nome),
    salvar: (nome, conteudo) => ipcRenderer.invoke('perfis:salvar', nome, conteudo),
    apagar: (nome) => ipcRenderer.invoke('perfis:apagar', nome),
  },
  confirmados: {
    ler: () => ipcRenderer.invoke('confirmados:ler'),
    salvar: (obj) => ipcRenderer.invoke('confirmados:salvar', obj),
  },
  audio: {
    listar: () => ipcRenderer.invoke('audio:listar'),
    definir: (id, volume, mudo) => ipcRenderer.invoke('audio:definir', id, volume, mudo),
    alternarMudo: (id) => ipcRenderer.invoke('audio:alternarMudo', id),   // devolve true se ficou mudo
  },
  apo: {
    estado: () => ipcRenderer.invoke('apo:estado'),
    gravar: (texto) => ipcRenderer.invoke('apo:gravar', texto),
  },
  inicio: {
    ler: () => ipcRenderer.invoke('inicio:ler'),
    definir: (ligado) => ipcRenderer.invoke('inicio:definir', ligado),
  },
  tecladoBluetooth: () => ipcRenderer.invoke('teclado:bluetooth'),
  modos: {
    registrar: (lista) => ipcRenderer.invoke('modos:registrar', lista),      // [{id, nome}] para o menu da bandeja
    ativo: (id) => ipcRenderer.invoke('modos:ativo', id),                   // marca ✓ na bandeja
    aoPedir: (cb) => ipcRenderer.on('modo:aplicar', (_e, id) => cb(String(id))),
  },
  mostrarJanela: () => ipcRenderer.invoke('janela:mostrar'),
  dados: {   // regras da troca automática e "Meus modos"
    ler: (nome) => ipcRenderer.invoke('dados:ler', nome),
    salvar: (nome, obj) => ipcRenderer.invoke('dados:salvar', nome, obj),
  },
  mic: {   // tecla Home (gravada como F24) muta o microfone
    atalho: (ligar) => ipcRenderer.invoke('mic:atalho', !!ligar),
    aoAlternar: (cb) => ipcRenderer.on('mic:alternar', () => cb()),
  },
  auto: {   // troca automática de modo
    vigiar: (ligar) => ipcRenderer.invoke('auto:vigiar', !!ligar),
    abertos: () => ipcRenderer.invoke('programas:abertos'),
    aoMudar: (cb) => ipcRenderer.on('programas', (_e, p) => cb(p)),
  },
  bandejaStatus: (texto) => ipcRenderer.invoke('bandeja:status', texto),
  versao: () => ipcRenderer.invoke('app:versao'),
  atualizacao: {
    verificar: () => ipcRenderer.invoke('atualizacao:verificar'),
    abrir: (url) => ipcRenderer.invoke('atualizacao:abrir', url),
  },
  abrir: (oque) => ipcRenderer.invoke('abrir', oque),
  anexarLog: (texto) => ipcRenderer.invoke('log:anexar', texto),
  bateria: { registrar: (linha) => ipcRenderer.invoke('bateria:registrar', linha) },   // bateria.csv
  pastaDados: () => ipcRenderer.invoke('pasta:dados'),
});
