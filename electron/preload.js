const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electron', {
  platform: process.platform,
  saveCrashReceipt: (data) => ipcRenderer.invoke('save-crash-receipt', data),
  getGpuConfig: () => ipcRenderer.invoke('get-gpu-config'),
  setGpuConfig: (config) => ipcRenderer.invoke('set-gpu-config', config),
  restartApp: () => ipcRenderer.invoke('restart-app'),
  ffmpegDecode: (filePath) => ipcRenderer.invoke('ffmpeg-decode', filePath)
});

contextBridge.exposeInMainWorld('debugAPI', {
  log: (message) => ipcRenderer.send('ui-log', message),
  // Get current memory snapshot
  reportMemory: async () => await process.getProcessMemoryInfo() 
});
