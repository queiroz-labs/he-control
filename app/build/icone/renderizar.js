// Uso: electron renderizar.js <saida.png> <largura> <altura> <html>
// Renderiza um HTML (com SVGs locais) num PNG, sem mostrar janela.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const [saida, w, h, html] = process.argv.slice(2);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: Number(w), height: Number(h), show: false, frame: false, transparent: true, webPreferences: { offscreen: true } });
  await win.loadFile(html);
  await new Promise((r) => setTimeout(r, 500));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: Number(w), height: Number(h) });
  fs.writeFileSync(saida, img.toPNG());
  app.quit();
});
