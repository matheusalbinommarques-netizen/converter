const { contextBridge, ipcRenderer, webUtils } = require('electron');

const invoke = channel => value => ipcRenderer.invoke(channel, value);
let onFiles;
contextBridge.exposeInMainWorld('api', {
  chooseFiles: invoke('choose-files'),
  pickOutput: invoke('pick-output'),
  preview: invoke('file-preview'),
  compare: invoke('compare-image'),
  setPaused: invoke('set-paused'),
  getSession: invoke('get-session'),
  getLastPreset: invoke('config-get-last-preset'),
  enqueueTasks: invoke('enqueue-tasks'),
  openInFolder: invoke('open-in-folder'),
  cancelPending: invoke('cancel-pending'),
  clearFinished: invoke('clear-finished'),
  setTheme: invoke('set-theme'),
  onFiles: callback => { onFiles = callback; },
  onQueueEvent: callback => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('queue-event', listener);
    return () => ipcRenderer.removeListener('queue-event', listener);
  },
});

window.addEventListener('dragover', event => event.preventDefault());
window.addEventListener('drop', async event => {
  event.preventDefault();
  if (!event.isTrusted || !onFiles) return;
  const paths = Array.from(event.dataTransfer?.files || [], file => webUtils.getPathForFile(file)).filter(Boolean);
  if (!paths.length) return;
  try {
    onFiles(await ipcRenderer.invoke('files-dropped', paths));
  } catch {
    onFiles(paths.map(path => ({ path, size: null })));
  }
});
