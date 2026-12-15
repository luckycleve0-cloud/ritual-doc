'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  load: () => ipcRenderer.invoke('data:load'),
  createDoc: (payload) => ipcRenderer.invoke('doc:create', payload),
  updateDoc: (id, payload, options) => ipcRenderer.invoke('doc:update', id, payload, options),
  deleteDoc: (id) => ipcRenderer.invoke('doc:delete', id),
  clearDemo: () => ipcRenderer.invoke('demo:clear'),
  attachFiles: (id) => ipcRenderer.invoke('doc:attach', id),
  removeAttachment: (docId, attachmentId) => ipcRenderer.invoke('doc:remove-attachment', docId, attachmentId),
  openPath: (target) => ipcRenderer.invoke('file:open', target),
  revealPath: (target) => ipcRenderer.invoke('file:reveal', target),
  printPdf: (payload) => ipcRenderer.invoke('print:pdf', payload),
  printEstimate: (payload) => ipcRenderer.invoke('estimate:print', payload),
  saveType: (type) => ipcRenderer.invoke('type:save', type),
  deleteType: (id) => ipcRenderer.invoke('type:delete', id),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  savePrice: (id, patch) => ipcRenderer.invoke('price:save', id, patch),
  exportBackup: () => ipcRenderer.invoke('backup:export'),
  exportFullBackup: () => ipcRenderer.invoke('backup:export-full'),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  openDataFolder: () => ipcRenderer.invoke('data:open-folder')
});
