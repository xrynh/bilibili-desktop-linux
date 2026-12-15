'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('biliShell', {
  ready: () => ipcRenderer.send('shell:ready'),
  nav: (action) => ipcRenderer.send('shell:nav', action),
  goto: (url) => ipcRenderer.send('shell:goto', url),
  search: (keyword) => ipcRenderer.send('shell:search', keyword),
  avatarClick: () => ipcRenderer.send('shell:avatar'),
  toggleTheme: () => ipcRenderer.send('shell:toggle-theme'),
  openSettings: () => ipcRenderer.send('shell:open-settings'),
  focusContent: () => ipcRenderer.send('shell:focus-content'),
  windowAction: (action) => ipcRenderer.send('shell:window', action),
  onState: (cb) => {
    const listener = (_ev, state) => cb(state);
    ipcRenderer.on('shell:state', listener);
    return () => ipcRenderer.removeListener('shell:state', listener);
  },
  onFocusSearch: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('shell:focus-search', listener);
    return () => ipcRenderer.removeListener('shell:focus-search', listener);
  },
});
