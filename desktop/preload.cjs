const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('angryPotatoDesktop', {
  quit: () => ipcRenderer.send('game:quit'),
  getFullscreen: () => ipcRenderer.invoke('game:get-fullscreen'),
  setFullscreen: enabled => ipcRenderer.invoke('game:set-fullscreen', enabled),
  onFullscreenChange: callback => {
    const listener = (_event, enabled) => callback(enabled);
    ipcRenderer.on('game:fullscreen-changed', listener);
    return () => ipcRenderer.removeListener('game:fullscreen-changed', listener);
  },
});
