const { app, BrowserWindow, ipcMain, dialog, shell, screen } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { QueueManager } = require('./core/queueManager');
const { createTask } = require('./core/taskTypes');
const { rememberLastPreset, getLastPreset } = require('./core/configService');
const { getSubfolderNameForKind, withTemporaryDirectory } = require('./infra/outputService');
const { modes, accepts, extensions, optionsFor } = require('./ui/catalog');

const config = require('./core/configService');
const {plan,scan}=require('./core/batchPlan');
const explorer=require('./infra/explorer');
let launchQueue=[],loaded=false,launchTimer;
function collectLaunch(args){
  const payload=explorer.parse(args,config.loadConfig().profiles);
  if(!payload) return;
  launchQueue.push(payload);
  sendLaunches();
}
function sendLaunches(){
  if(!loaded || !launchQueue.length) return;
  clearTimeout(launchTimer);
  launchTimer=setTimeout(async()=>{
    const groups=new Map();
    for(const item of launchQueue.splice(0)){
      const key=JSON.stringify([item.kind,item.options]);
      if(!groups.has(key)) groups.set(key,{...item,paths:[]});
      groups.get(key).paths.push(...item.paths);
    }
    for(const {kind,options,paths} of groups.values()){
      const files=await registerFiles(paths);
      mainWindow?.webContents.send('explorer-selection',{kind,options,files});
    }
  },450);
}
const queueManager = new QueueManager();
const recovery = new (require('./core/recovery').Recovery)();
const initialLimit = config.loadConfig().parallelImages;
if ([1,2,3,4].includes(initialLimit)) queueManager.setParallel(initialLimit);
for (const event of ['started','completed','cancelled','failed']) {
  queueManager.on('task-'+event,task=>recovery.update(task));
}
const inputFolders=new Set();
let scanning;
handle('parallel', n=>{
  queueManager.setParallel(n);
  config.updateConfig({parallelImages:n});
  return n;
});
const source = path.join(__dirname, 'index.html');
const approvedFiles = new Set();
const approvedFolders = new Set();
handle('media-preview',require('./infra/mediaPreview')(require('electron'),approvedFiles));
handle('trace-preview',async ({file,options})=>{
  if(!approvedFiles.has(file) || !accepts('trace',file)) throw Error('Selecione uma imagem.');
  const svg=await require('./core/trace').trace(file,optionsFor('trace',options));
  return 'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64');
});
const active = t => ['pending', 'running'].includes(t.status);
let mainWindow;
let quitWhenIdle = false;
const overlay = dark => ({
  color: dark ? '#171922' : '#f6f7fb',
  symbolColor: dark ? '#f2f3fd' : '#24263a', height: 38,
});

function createWindow() {
  const area = screen.getPrimaryDisplay().workAreaSize;
  mainWindow = new BrowserWindow({
    width: Math.min(area.width, 1280), height: Math.min(area.height, 834),
    minWidth: Math.min(area.width, 820), minHeight: Math.min(area.height, 600),
    title: 'Universal Converter', backgroundColor: '#f6f7fb', show: false,
    titleBarStyle: 'hidden', titleBarOverlay: overlay(false),
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'logo', 'converter.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false,
    },
  });
  const contents = mainWindow.webContents;
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', event => event.preventDefault());
  contents.session.setPermissionRequestHandler((_wc, _permission, done) => done(false));
  mainWindow.loadFile(source);
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('close', event => {
    if (!queueManager.queue.some(active)) return;
    event.preventDefault();
    const action = dialog.showMessageBoxSync(mainWindow, {
      type: 'question', title: 'Conversões em andamento',
      message: 'Ainda há conversões na fila.',
      detail: queueManager.isPaused ? 'Ao escolher fechar no fim, a fila será retomada para concluir os arquivos.' :
        'Você pode acompanhar as tarefas ou fechar o aplicativo quando elas terminarem.',
      buttons: ['Continuar aqui', 'Fechar ao terminar'], defaultId: 0, cancelId: 0,
    });
    quitWhenIdle = action === 1;
    if (quitWhenIdle) {
      setPaused(false);
      mainWindow.minimize();
    }
  });
  mainWindow.on('restore', () => { quitWhenIdle = false; });
  mainWindow.on('closed', () => { mainWindow = null; });
}

function handle(channel, callback) {
  ipcMain.handle(channel, (event, payload) => {
    if (!mainWindow || event.sender !== mainWindow.webContents ||
        event.senderFrame !== mainWindow.webContents.mainFrame ||
        event.senderFrame.url !== pathToFileURL(source).href) {
      throw new Error('Janela não autorizada.');
    }
    return callback(payload);
  });
}

async function registerFiles(paths) {
  const result = [];
  const files = [...new Set(paths)].filter(file => typeof file === 'string' && path.isAbsolute(file));
  for (let offset = 0; offset < files.length; offset += 12) {
    const slice = files.slice(offset,offset+12);
    result.push(...await Promise.all(slice.map(async file => {
      const info = await fs.stat(file).catch(() => null);
      if (info?.isFile()) approvedFiles.add(file);
      if (info?.isDirectory()) { inputFolders.add(file); return {path:file,directory:true,size:null}; }
      return { path: file, size: info?.isFile() ? info.size : null };
    })));
  }
  return result;
}

handle('choose-files', async kind => {
  const mode = Object.hasOwn(modes, kind) ? modes[kind] : null;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Adicionar arquivos', properties: ['openFile', 'multiSelections'],
    filters: [{ name: mode?.title || 'Formatos compatíveis', extensions: mode?.inputs || extensions }],
  });
  return result.canceled ? [] : registerFiles(result.filePaths);
});
handle('files-dropped', registerFiles);
handle('choose-folder',async()=>{
  const result=await dialog.showOpenDialog(mainWindow,{title:'Adicionar pasta',properties:['openDirectory','multiSelections']});
  return result.canceled ? [] : registerFiles(result.filePaths);
});
handle('scan-cancel',()=>scanning?.abort());
handle('scan-folder',async({paths,recursive})=>{
  if(scanning || !paths.every(p=>inputFolders.has(p))) throw Error('Selecione as pastas novamente.');
  scanning=new AbortController();
  try {
    const result=await scan(paths,recursive===true,scanning.signal,n=>mainWindow?.webContents.send('scan-count',n));
    for(const file of result.files) if(extensions.includes(path.extname(file.path).slice(1).toLowerCase())) approvedFiles.add(file.path);
    return result;
  } finally {scanning=null;}
});
handle('pick-output', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Escolher pasta de saída', properties: ['openDirectory', 'createDirectory'],
  });
  if (result.canceled) return null;
  const [folder] = result.filePaths;
  approvedFolders.add(folder);
  return folder;
});

let imaging;
function imageEngine() {
  if (!imaging) {
    imaging = require('sharp');
    imaging.cache({ files: 0, memory: 24, items: 40 });
  }
  return imaging;
}
handle('file-preview', async file => {
  if (!approvedFiles.has(file) || !accepts('image', file)) return null;
  try {
    const sharp = imageEngine();
    const image = sharp(file, { limitInputPixels: 50_000_000 });
    const { width, height, pages, orientation } = await image.metadata();
    const data = await image.rotate().resize(112, 112, { fit: 'inside' }).png().toBuffer();
    const swapped = orientation >= 5;
    return { url: `data:image/png;base64,${data.toString('base64')}`,
      width: swapped ? height : width, height: swapped ? width : height, animated: pages > 1 };
  } catch { return null; }
});

handle('pdf-pages',files=>{
  if(!Array.isArray(files) || !files.every(file=>approvedFiles.has(file) && accepts('pdf-organize',file)))
    throw Error('Selecione os documentos novamente.');
  return require('./core/pdfTools').thumbnails(files);
});
let comparison=Promise.resolve();
handle('compare-image', payload=>{
  const result=comparison.then(()=>compare(payload));
  comparison=result.catch(()=>{});
  return result;
});
async function compare({file,options}) {
  if (!approvedFiles.has(file) || !accepts('image',file)) throw new Error('Selecione uma imagem primeiro.');

  const checked = optionsFor('image',options);
  const sharp = imageEngine();

    const meta = await sharp(file).metadata();
    if (meta.pages > 1 || meta.width * meta.height > 24000000) {
      throw new Error('A comparação aceita imagens estáticas de até 24 megapixels. Você pode converter normalmente.');
    }
    const preview = async input => {
      const bytes = await sharp(input).autoOrient().resize(920,570,{fit:'inside',withoutEnlargement:true}).png().toBuffer();
      return 'data:image/png;base64,' + bytes.toString('base64');
    };
    return await withTemporaryDirectory(app.getPath('temp'), async outputDir => {
      const result = await require('./infra/imageConverter').convertImage(file,{ ...checked,outputDir });
      const output=result.file || result;
      const {width,height} = await sharp(output).metadata();
      return {
        warning:result.warning, original: await preview(file), converted: await preview(output), width, height,
        before: (await fs.stat(file)).size, after: (await fs.stat(output)).size,
      };
    });
}

handle('sheet-preview', file => {
  if (!approvedFiles.has(file) || !accepts('spritesheet-video', file))
    throw new Error('Selecione uma spritesheet primeiro.');
  return require('./core/spritesheetToVideoService').inspectSheet(file, true);
});

const {flows,changeFlow}=require('./core/workflows');
const updates=new (require('./infra/updates').Updates)({
  folder:path.join(app.getPath('userData'),'updates'),local:app.getVersion(),
  busy:()=>queueManager.isProcessing || queueManager.queue.some(active) || Boolean(monitor.current),
});
function updateStatus(){
  const cfg=config.loadConfig();
  return {...updates.status,automatic:cfg.automaticUpdates===true,deferred:cfg.deferUpdates>Date.now()};
}
handle('update',async ({action,enabled})=>{
  if(action==='auto') config.updateConfig({automaticUpdates:enabled===true});
  else if(action==='later') config.updateConfig({deferUpdates:Date.now()+86400000});
  else if(action==='check') await updates.check();
  else if(action==='download') await updates.download();
  else if(action==='install'){await updates.install();app.quit();}
  return updateStatus();
});
async function autoUpdate(){
  const {automatic,deferred}=updateStatus();
  if(!app.isPackaged || !automatic || deferred) return;
  const status=await updates.check();
  if(!status.version || status.ready || !updateStatus().automatic || updateStatus().deferred) return;
  try{await updates.download();}
  catch(e){updates.status.message=e.message;}
  if(mainWindow && !mainWindow.isDestroyed() && updateStatus().automatic && !updateStatus().deferred)
    mainWindow.webContents.send('update-status',updateStatus());
}
const monitor=new (require('./core/folderMonitor').FolderMonitor)(async (files,watch,stale)=>{
  for(const file of files) approvedFiles.add(file);
  await prepare({kind:'image',flowId:watch.flow.id,filePaths:files,outputDir:watch.output,remember:false},false,stale);
});
app.on('before-quit',()=>monitor.stop());
handle('flows',payload=>{
  if(payload.action==='delete' && monitor.current?.flow.id===payload.id) throw Error('Pare o monitoramento antes de excluir o fluxo.');
  return changeFlow(payload);
});
handle('monitor',async ({action,id})=>{
  if(updates.installing) throw Error('Atualização em andamento.');
  if(action==='start'){
    const flow=flows().find(f=>f.id===id);
    if(!flow) throw Error('Escolha um fluxo.');
    const choose=async title=>{
      const result=await dialog.showOpenDialog(mainWindow,{title,properties:['openDirectory','createDirectory']});
      return result.canceled ? null : result.filePaths[0];
    };
    const input=await choose('Pasta de entrada · apenas novos arquivos');
    if(!input) return monitor.current;
    const output=await choose('Pasta independente para os resultados');
    if(!output) return monitor.current;
    const watch=await monitor.start(input,output,flow);
    approvedFolders.add(watch.output);
  } else if(action==='stop') monitor.stop();
  else if(action==='pause' && monitor.current) monitor.current.paused=!monitor.current.paused;
  return monitor.current;
});
async function prepare({ kind, filePaths, options, outputDir, rename, pageOrder, retryIds, flowId, remember = true }, preview=false,stale) {
  let flowName;
  if(flowId){
    const flow=flows().find(f=>f.id===flowId);
    if(!flow || kind!=='image') throw Error('Fluxo incompatível.');
    options=flow.options;
    rename=flow.rename;
    flowName=flow.name;
  }
  if (!Object.hasOwn(modes, kind) || !Array.isArray(filePaths) || !filePaths.length ||
      !filePaths.every(p => approvedFiles.has(p) && accepts(kind, p))) {
    throw new Error('Confira se os arquivos são compatíveis com a conversão.');
  }
  if (outputDir && !approvedFolders.has(outputDir)) throw new Error('Escolha novamente a pasta de saída.');
  const checked = optionsFor(kind, options);
  const paths = Array.from(new Set(filePaths));
  const plans = await plan(kind,paths,checked,rename,outputDir);
  if(preview) return plans;
  if(retryIds) {
    const prior=new Map(queueManager.queue.map(t=>[t.id,t]));
    for(const [i,planned] of plans.entries()){
      const old=prior.get(retryIds[i]);
      if(!old || kind!==old.kind || planned.inputPaths.some((p,k)=>old.inputPaths[k]!==p))
        throw Error('A tarefa original não está mais disponível.');
      planned.plannedName=old.options.plannedName;
      planned.conflict=old.options.conflict;
      flowName=old.options.flowName;
    }
  }
  if (kind === 'spritesheet-video') {
    const { inspectSheet } = require('./core/spritesheetToVideoService');
    const { resolveGrid } = require('./core/sheetGrid');
    for (const file of paths) {
      try { resolveGrid(await inspectSheet(file), checked); }
      catch (error) { throw new Error(path.basename(file) + ' · ' + error.message); }
    }
  }
  if (remember) {
    // A geometria se refere à folha escolhida e não deve passar à próxima.
    const preset = kind === 'spritesheet-video' ? { fps: checked.fps } : checked;
    const {startSec,endSec,...reusable}=preset;
    try { rememberLastPreset(kind, reusable); }
    catch (error) { console.warn('Não foi possível salvar os ajustes.', error.message); }
  }
  const batchId = require('node:crypto').randomUUID();
  const tasks = plans.map(({inputPaths,plannedName,conflict}) => createTask({
    batchId, kind, inputPaths, options:{...checked,plannedName,conflict,flowName,...(outputDir ? {outputDir} : {}),
      ...(kind==='pdf-organize' ? {pageOrder}: {})},
  }));
  if(stale?.()) throw Error('Monitoramento interrompido.');
  if(updates.installing) throw Error('Atualização em andamento.');
  recovery.add(tasks);
  for (const task of tasks) queueManager.addTask(task);
  return tasks;
}
handle('plan',payload=>prepare(payload,true));
handle('enqueue-tasks',payload=>prepare(payload));
handle('recover',async({action,id})=>{
  const jobs=recovery.saved.filter(t=>action==='discard' || (action==='resume' ? t.status==='pending' : t.id===id));
  if(updates.installing) throw Error('Atualização em andamento.');
  if(action==='discard'){recovery.dismiss(jobs.map(t=>t.id));return;}
  for(const job of jobs){
    if(job.options.outputDir) {
      if(!path.isAbsolute(job.options.outputDir)) throw Error('Destino inválido.');
      approvedFolders.add(job.options.outputDir);
    }
    const files=await registerFiles(job.inputPaths);
    if(action==='review') {
      recovery.dismiss([job.id]);
      return {job,files};
    }
    if(action!=='resume') throw Error('Escolha uma ação de recuperação.');
    const task=createTask(job);
    task.id=job.id;
    recovery.saved=recovery.saved.filter(t=>t.id!==job.id);
    queueManager.addTask(task);
  }
});
handle('config-get-last-preset', kind => Object.hasOwn(modes, kind) ? getLastPreset(kind) : null);
const appDir=process.defaultApp ? __dirname : undefined;
handle('explorer-toggle', async enabled=>{
  await explorer.integrate(enabled===true,config.loadConfig().profiles,appDir);
  config.updateConfig({explorer:enabled===true});
  return enabled===true;
});
handle('explorer-ready',()=>{loaded=true;sendLaunches();});
handle('profile-change',async payload=>{
  const profiles=config.changeProfile(payload);
  if(config.loadConfig().explorer) await explorer.integrate(true,profiles,appDir);
  return profiles;
});
handle('get-session', () => ({
  flows:flows(),explorer:config.loadConfig().explorer===true, profiles: config.loadConfig().profiles, parallel:queueManager.parallel, recovery:recovery.saved, recoveryError:recovery.unavailable,
  tasks: queueManager.queue, version: app.getVersion(), paused: queueManager.isPaused,
  destinations: Object.fromEntries(Object.keys(modes).map(kind => [kind, getSubfolderNameForKind(kind)])),
}));
function setPaused(value) {
  const paused = queueManager.setPaused(value === true);
  forward('queue-state', null);
  return paused;
}
handle('set-paused',setPaused);
handle('set-theme', dark => mainWindow.setTitleBarOverlay(overlay(dark === true)));
handle('open-in-folder', async file => {
  if (!queueManager.queue.some(t => t.resultPaths?.includes(file))) throw new Error('Saída desconhecida.');
  await fs.access(file).catch(() => { throw new Error('O arquivo foi removido ou mudou de lugar.'); });
  shell.showItemInFolder(file);
});
handle('cancel-task', id => queueManager.cancel(id));
handle('clear-finished', () => {
  const removed = queueManager.queue.filter(item => !active(item)).map(item => item.id);
  queueManager.queue = queueManager.queue.filter(active);
  return removed;
});

function forward(type, task) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('queue-event', { type, task, paused:queueManager.isPaused });
}
for (const name of ['task-added', 'task-started', 'task-progress', 'task-cancelled', 'task-completed', 'task-failed']) {
  queueManager.on(name, task => forward(name, task));
}
queueManager.on('idle', () => {
  forward('idle', null);
  if (quitWhenIdle) app.quit();
});

if(!app.requestSingleInstanceLock()) app.quit();
else {
app.on('second-instance',(_,args)=>{
  if(mainWindow?.isMinimized()) mainWindow.restore();
  mainWindow?.focus();
  collectLaunch(args);
});
let preparing=false;
app.whenReady().then(async () => {
  collectLaunch(process.argv);
  app.setName('Universal Converter');
  app.setAppUserModelId('net.matheus.converter');
  const open=()=>{
    createWindow();
    preparing=false;
    setTimeout(autoUpdate,6000).unref();
    setInterval(autoUpdate,86400000).unref();
  };
  if(!app.isPackaged || !require('./package.json').acquireEngines) return open();
  preparing=true;
  await require('./infra/firstRun')(open);
}).catch(error=>{dialog.showErrorBox('Erro ao iniciar',error.message);app.quit();});
app.on('window-all-closed', () => {if(!preparing) app.quit();});
}
