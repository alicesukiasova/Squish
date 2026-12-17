const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('storage', {
  load: () => ipcRenderer.invoke('squish:load'),
  save: (data) => ipcRenderer.invoke('squish:save', data),
});
