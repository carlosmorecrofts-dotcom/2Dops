// 2Dops for Windows: content drafts and posts on your own AI key.
// The window shell follows 2DSUITE: frameless, the app bar is the title bar,
// one instance, links open in the user's browser.
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');

let win = null;
if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 420, minHeight: 560,
    frame: false, titleBarStyle: 'hidden', roundedCorners: true,
    backgroundColor: '#03060d', title: '2Dops', show: false,
    icon: path.join(__dirname, 'build', 'icon.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  win.once('ready-to-show', () => win.show());
  // Platform pages ("copy and open") go to the user's own browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:\/\//i.test(url)) shell.openExternal(url); }
  });
  win.on('closed', () => { win = null; });
}

ipcMain.on('win', (e, what) => {
  if (!win || win.isDestroyed()) return;
  try {
    if (what === 'min') win.minimize();
    else if (what === 'max') win.isMaximized() ? win.unmaximize() : win.maximize();
    else if (what === 'close') win.close();
  } catch (_) {}
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
