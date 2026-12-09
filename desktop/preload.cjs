'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  address: () => ipcRenderer.invoke('configured-url'),
  connect: (value) => ipcRenderer.invoke('connect-server', value),
  sources: () => ipcRenderer.invoke('screen-sources'),
  pick: (id) => ipcRenderer.invoke('selected-source', id),
});
