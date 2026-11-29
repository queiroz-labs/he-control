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
  },
  apo: {
    estado: () => ipcRenderer.invoke('apo:estado'),
    gravar: (texto) => ipcRenderer.invoke('apo:gravar', texto),
  },
  abrir: (oque) => ipcRenderer.invoke('abrir', oque),
  anexarLog: (texto) => ipcRenderer.invoke('log:anexar', texto),
  pastaDados: () => ipcRenderer.invoke('pasta:dados'),
});
