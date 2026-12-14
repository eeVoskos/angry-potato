const { app, BrowserWindow, dialog, ipcMain, Menu, protocol } = require('electron');
const path = require('node:path');
const { home, serveGame } = require('./game-origin.cjs');
const { readFullscreen, saveFullscreen } = require('./video.cjs');

app.setName('Angry Potato');
if (process.platform === 'win32') app.setAppUserModelId('io.github.eevoskos.angrypotato');
// Electron creates userData from the product name, independently of the
// install location. This also honors --user-data-dir for isolated playtests.
protocol.registerSchemesAsPrivileged([{
  scheme: 'potato',
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true },
}]);

let gameWindow;
app.whenReady().then(async () => {
  protocol.handle('potato', request => serveGame(request, path.join(__dirname, 'game')));
  const videoFile = path.join(app.getPath('userData'), 'video.json');
  gameWindow = new BrowserWindow({
    width: 1280, height: 720, minWidth: 568, minHeight: 320, useContentSize: true,
    title: 'Angry Potato', backgroundColor: '#23140d', show: false,
    // Omit the option for windowed launches: explicit false also disables
    // the native fullscreen control on macOS.
    ...(readFullscreen(videoFile) ? { fullscreen: true } : {}),
    icon: process.platform === 'win32' ? path.join(__dirname, 'AngryPotato.ico') : undefined,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  const contents = gameWindow.webContents;
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', event => event.preventDefault());
  const fromGame = event => event.sender === contents && event.senderFrame === contents.mainFrame && event.senderFrame?.url === home;
  ipcMain.on('game:quit', event => {
    if (fromGame(event)) app.quit();
  });
  ipcMain.handle('game:get-fullscreen', event => {
    if (!fromGame(event)) throw new Error('Not the game window');
    return gameWindow.isFullScreen();
  });
  ipcMain.handle('game:set-fullscreen', (event, enabled) => {
    if (!fromGame(event) || typeof enabled !== 'boolean') throw new Error('Invalid fullscreen request');
    if (gameWindow.isFullScreen() !== enabled) gameWindow.setFullScreen(enabled);
  });
  // macOS transitions asynchronously. The window events are authoritative
  // for both the in-game switch and the native View menu / green window button.
  let closing = false;
  gameWindow.on('close', () => { closing = true; });
  function fullscreenChanged(enabled) {
    if (closing) return;
    saveFullscreen(videoFile, enabled);
    contents.send('game:fullscreen-changed', enabled);
  }
  gameWindow.on('enter-full-screen', () => fullscreenChanged(true));
  gameWindow.on('leave-full-screen', () => fullscreenChanged(false));
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([
    { role: 'appMenu' }, { role: 'windowMenu' }, { label: 'View', submenu: [{ role: 'togglefullscreen' }] },
  ]) : null);
  gameWindow.once('ready-to-show', () => gameWindow.show());
  await gameWindow.loadURL(home);
}).catch(error => {
  dialog.showErrorBox('Angry Potato could not start', error.message);
  app.quit();
});
app.on('window-all-closed', () => app.quit());
