// @ts-check
const { contextBridge, ipcRenderer, webUtils } = require('electron');

/** @template {keyof import('./contracts/converter').Channels} K
 * @param {K} channel
 * @returns {import('./contracts/converter').Invoke<K>}
 */
const invoke = channel => value => ipcRenderer.invoke(channel, value);
/** @type {Parameters<import('./contracts/converter').Bridge['onFiles']>[0] | undefined} */
let onFiles;
/** @type {import('./contracts/converter').Bridge} */
const bridge = {
  chooseFiles: invoke('choose-files'),
  explorer: invoke('explorer-toggle'),
  onExplorer: callback=>{
    ipcRenderer.on('explorer-selection',(_,payload)=>callback(payload));
    return ipcRenderer.invoke('explorer-ready');
  },
  chooseFolder: invoke('choose-folder'),
  scanFolder: invoke('scan-folder'),
  cancelScan: invoke('scan-cancel'),
  scanProgress: callback => {
    /** @type {(event:Electron.IpcRendererEvent,n:number)=>void} */
    const listener = (_,n)=>callback(n);
    ipcRenderer.on('scan-count',listener);
    return ()=>ipcRenderer.removeListener('scan-count',listener);
  },
  plan: invoke('plan'),
  recover: invoke('recover'),
  update: invoke('update'),
  onUpdate: callback=>{ipcRenderer.on('update-status',(_,status)=>callback(status));},
  flows: invoke('flows'),
  monitor: invoke('monitor'),
  parallel: invoke('parallel'),
  pickOutput: invoke('pick-output'),
  preview: invoke('file-preview'),
  sheetPreview: invoke('sheet-preview'),
  mediaPreview: invoke('media-preview'),
  tracePreview: invoke('trace-preview'),
  pdfPages: invoke('pdf-pages'),
  compare: invoke('compare-image'),
  setPaused: invoke('set-paused'),
  changeProfile: invoke('profile-change'),
  getSession: invoke('get-session'),
  getLastPreset: invoke('config-get-last-preset'),
  enqueueTasks: invoke('enqueue-tasks'),
  openInFolder: invoke('open-in-folder'),
  cancelTask: invoke('cancel-task'),
  clearFinished: invoke('clear-finished'),
  setTheme: invoke('set-theme'),
  onFiles: callback => { onFiles = callback; },
  onQueueEvent: callback => {
    /** @type {(event:Electron.IpcRendererEvent,data:import('./contracts/converter').QueueEvent)=>void} */
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('queue-event', listener);
    return () => ipcRenderer.removeListener('queue-event', listener);
  },
};
contextBridge.exposeInMainWorld('api',bridge);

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
