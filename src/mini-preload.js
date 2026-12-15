'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('biliPlayer', {
  ready: () => ipcRenderer.send('player:ready'),
  action: (name) => ipcRenderer.send('player:action', name),
  onState: (cb) => {
    const listener = (_ev, state) => cb(state);
    ipcRenderer.on('player:state', listener);
    return () => ipcRenderer.removeListener('player:state', listener);
  },
});
