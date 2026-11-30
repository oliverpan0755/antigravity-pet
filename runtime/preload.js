'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('petHost', {
  bootstrap: () => ipcRenderer.invoke('pet:bootstrap'),
  setBounds: (bounds) => ipcRenderer.send('pet:set-bounds', bounds),
  setIgnoreMouse: (ignore) => ipcRenderer.send('pet:set-ignore-mouse', !!ignore),
  setInputState: (state) => ipcRenderer.send('pet:input-state', state),
  showMenu: (cfg) => ipcRenderer.send('pet:show-menu', cfg),
  notify: (title, body) => ipcRenderer.send('pet:notify', { title, body }),
  toggleFish: (want) => ipcRenderer.send('pet:toggle-fish', want),
  saveConfig: (patch) => ipcRenderer.invoke('pet:save-config', patch),
  rescanAssets: () => ipcRenderer.invoke('pet:rescan-assets'),
  openAssets: () => ipcRenderer.send('pet:open-assets'),
  openConsole: () => ipcRenderer.send('pet:open-console'),
  quit: () => ipcRenderer.send('pet:quit'),
  onHostCommand: (cb) => ipcRenderer.on('host-command', (_e, payload) => cb(payload)),
  onAssetsUpdated: (cb) => ipcRenderer.on('assets-updated', (_e, assets) => cb(assets)),
  onDesktopChanged: (cb) => ipcRenderer.on('desktop-changed', (_e, geo) => cb(geo)),
});
