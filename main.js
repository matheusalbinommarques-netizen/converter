const { app, BrowserWindow, ipcMain, dialog, shell, screen } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { QueueManager } = require('./core/queueManager');
const { createTask } = require('./core/taskTypes');
const { rememberLastPreset, getLastPreset } = require('./core/configService');
const { getSubfolderNameForKind, withTemporaryDirectory } = require('./infra/outputService');
const { modes, grouped, accepts, extensions, optionsFor } = require('./ui/catalog');

const queueManager = new QueueManager();
const source = path.join(__dirname, 'index.html');
const approvedFiles = new Set();
const approvedFolders = new Set();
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

let comparing = false;
handle('compare-image', async ({file,options}) => {
  if (!approvedFiles.has(file) || !accepts('image',file)) throw new Error('Selecione uma imagem primeiro.');
  if (comparing) throw new Error('Aguarde a prévia anterior terminar.');
  const checked = optionsFor('image',options);
  const sharp = imageEngine();
  comparing = true;
  try {
    const meta = await sharp(file).metadata();
    if (meta.pages > 1 || meta.width * meta.height > 24000000) {
      throw new Error('A comparação aceita imagens estáticas de até 24 megapixels. Você pode converter normalmente.');
    }
    const preview = async input => {
      const bytes = await sharp(input).autoOrient().resize(920,570,{fit:'inside',withoutEnlargement:true}).png().toBuffer();
      return 'data:image/png;base64,' + bytes.toString('base64');
    };
    return await withTemporaryDirectory(app.getPath('temp'), async outputDir => {
      const output = await require('./infra/imageConverter').convertImage(file,{ ...checked,outputDir });
      const {width,height} = await sharp(output).metadata();
      return {
        original: await preview(file), converted: await preview(output), width, height,
        before: (await fs.stat(file)).size, after: (await fs.stat(output)).size,
      };
    });
  } finally { comparing = false; }
});

handle('enqueue-tasks', ({ kind, filePaths, options, outputDir, remember = true }) => {
  if (!Object.hasOwn(modes, kind) || !Array.isArray(filePaths) || !filePaths.length ||
      !filePaths.every(p => approvedFiles.has(p) && accepts(kind, p))) {
    throw new Error('Confira se os arquivos são compatíveis com a conversão.');
  }
  if (outputDir && !approvedFolders.has(outputDir)) throw new Error('Escolha novamente a pasta de saída.');
  const checked = optionsFor(kind, options);
  if (remember) {
    try { rememberLastPreset(kind, checked); }
    catch (error) { console.warn('Não foi possível salvar os ajustes.', error.message); }
  }
  const paths = Array.from(new Set(filePaths));
  const groups = grouped(kind) ? [paths] : paths.map(p => [p]);
  const tasks = groups.map(inputPaths => createTask({
    kind, inputPaths, options: { ...checked, ...(outputDir ? { outputDir } : {}) },
  }));
  for (const task of tasks) queueManager.addTask(task);
  return tasks;
});
handle('config-get-last-preset', kind => Object.hasOwn(modes, kind) ? getLastPreset(kind) : null);
handle('get-session', () => ({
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
handle('cancel-pending', id => {
  const task = queueManager.queue.find(item => item.id === id);
  if (task?.status !== 'pending') return false;
  task.status = 'cancelled';
  forward('task-cancelled', task);
  return true;
});
handle('clear-finished', () => {
  const removed = queueManager.queue.filter(item => !active(item)).map(item => item.id);
  queueManager.queue = queueManager.queue.filter(active);
  return removed;
});

function forward(type, task) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('queue-event', { type, task, paused:queueManager.isPaused });
}
for (const name of ['task-added', 'task-started', 'task-completed', 'task-failed']) {
  queueManager.on(name, task => forward(name, task));
}
queueManager.on('idle', () => {
  forward('idle', null);
  if (quitWhenIdle) app.quit();
});

app.whenReady().then(() => {
  app.setName('Universal Converter');
  app.setAppUserModelId('net.matheus.converter');
  createWindow();
});
app.on('window-all-closed', () => app.quit());
