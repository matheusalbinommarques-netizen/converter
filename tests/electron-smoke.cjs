// Execute com npm run test:ui. A janela fica oculta. Somente os diálogos nativos
// e as respostas do servidor de atualizações usam dados de teste.
const assert = require('node:assert/strict');
const { app, BrowserWindow, dialog } = require('electron');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { createRequire } = require('node:module');
const { setTimeout: delay } = require('node:timers/promises');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'converter-ui-'));
Object.assign(process.env, {
  USERPROFILE: home, HOME: home, TEMP: home, TMP: home, APPDATA: home, LOCALAPPDATA: home,
});
assert.equal(os.homedir(), home);
app.setPath('userData', path.join(home, 'profile'));
app.disableHardwareAcceleration();
dialog.showErrorBox = (title, message) => { console.error(title, message); app.exit(1); };
process.once('uncaughtException', error => { console.error(error); app.exit(1); });
const bundle = process.argv.includes('--bundle') || process.argv.includes('--installed');
const resources = bundle && require('./bundle-path.cjs')();
const root = bundle ? path.join(resources,'app.asar') : path.resolve(__dirname,'..');
const load = createRequire(path.join(root,'package.json'));
if (bundle) {
  // No Electron de desenvolvimento, defaultApp é imutável. Use a resolução de
  // binários do pacote em um módulo isolado e mantenha o runtime inalterado.
  const vm = require('node:vm');
  const filename = load.resolve('./infra/binaryPaths');
  const pathsModule = new (require('node:module').Module)(filename);
  const compile = vm.runInThisContext('(function(module,require,process,__dirname){\n' +
    fs.readFileSync(filename,'utf8') + '\n})',{filename});
  compile(pathsModule, createRequire(filename), {resourcesPath:resources,platform:process.platform,env:process.env}, path.dirname(filename));
  pathsModule.loaded = true;
  require.cache[filename] = pathsModule;
  assert.equal(load('./infra/binaryPaths').BIN_ROOT,path.join(resources,'bin','win'));
}
app.getVersion = () => load('./package.json').version;
const errors = [];
const destination = path.join(home, 'Saída');
fs.mkdirSync(destination);
const samples = ['Maré.png', 'Montanha.png', 'Horizonte.png'].map(name => path.join(home, name));
// Paisagens sintéticas com bordas finas, transparência e gradientes. Permitem
// avaliar o enquadramento da miniatura e o alinhamento do antes e depois.
function sample(index) {
  const [sky,horizon,sea,near] = [
    ['#6083e6','#ffb296','#3879ab','#113e6a'],
    ['#392b79','#bb91f4','#683ea5','#241d54'],
    ['#e17b70','#ffe0b8','#bd5156','#532456'],
  ][index];
  const waves = Array.from({length:35},(_,i) =>
    `<path d="M${465-(i*37%118)} ${331+i*5}h${(i*47%160)+8}" stroke="#fff5d6" stroke-width="${1+i%3}" opacity=".55"/>`).join('');
  const art = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="560">
    <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${horizon}"/></linearGradient>
    <linearGradient id="sea" x2="0" y2="1"><stop stop-color="${sea}"/><stop offset="1" stop-color="${near}"/></linearGradient></defs>
    <rect width="800" height="326" fill="url(#sky)"/><circle cx="468" cy="${245-62*index}" r="68" fill="#fff4cd"/>
    <path d="M0 184L94 125 215 228 237 217 384 325H0 M800 114L732 165 681 149 530 325H800" fill="${sea}" opacity=".65"/>
    <rect y="324" width="800" height="236" fill="url(#sea)"/>${waves}
    <path d="M0 235L75 220 144 261 188 308 327 355 0 380 M800 201L682 295 618 332 597 345 800 364 M0 425L203 475 333 512 512 560H0 M800 380L525 560H800" fill="${near}"/>
    <g stroke="${near}" fill="none" stroke-width="4" stroke-linecap="round">
      <path d="M259 103q14 0 22 11q6-13 20-16 M307 144q10 0 15 7q4-9 14-10 M229 152q9 0 14 7q4-9 13-10"/>
    </g></svg>`;
  return Buffer.from(art);
}
const invalid = path.join(home, 'Incompleta.png');
fs.writeFileSync(invalid, 'arquivo inválido');
let files = samples, folderChoice;
const monitorOut=path.join(home,'Automático');
fs.mkdirSync(monitorOut);
const recoveryRoot=path.join(home,'.converter');
fs.mkdirSync(recoveryRoot,{recursive:true});
const interrupted={batchId:'old',kind:'image',inputPaths:[invalid],options:{targetFormat:'webp',outputDir:destination}};
fs.writeFileSync(path.join(recoveryRoot,'queue.jsonl'),[{id:'lost',job:interrupted},{id:'lost',status:'running'},
  {id:'waiting',job:interrupted},{id:'done',job:interrupted},{id:'done',status:'completed'}].map(x=>JSON.stringify(x)).join('\n'));
dialog.showOpenDialog = async (_, options) => ({
  canceled: false, filePaths: options.properties.includes('openDirectory') ? [options.title?.startsWith('Pasta independente') ? monitorOut : folderChoice || destination] : files,
});
const created = once(app, 'browser-window-created');
BrowserWindow.prototype.show = function () {};
let networkChecks=0, simulateRelease=false;
globalThis.fetch=async url=>{
  networkChecks++;
  if(!simulateRelease) throw Error('offline');
  assert.match(url,/\/releases\/latest\/download\/latest\.yml$/);
  const hash=Buffer.alloc(64).toString('base64');
  return {ok:true,url,text:async()=>'version: 1.0.0\npath: UniversalConverter-Setup-1.0.0-x64.exe\nsha512: '+hash};
};
load('./main.js');

async function test() {
  const [, win] = await created;
  const wc = win.webContents;
  wc.setBackgroundThrottling(false);
  wc.on('console-message', details => {
    if (details.level === 'error') {
      console.error(details.message);
      errors.push(details.message);
    }
  });
  wc.on('preload-error', (_event, _file, error) => errors.push(String(error)));
  const run = js => wc.executeJavaScript(js);
  const until = async condition => {
    for (let i = 0; i < 300; i++) {
      if (await run(condition)) return;
      await delay(50);
    }
    const status=await run(`({
      rows:document.querySelectorAll('#file-list .row').length,
      busy:document.querySelector('#workspace').inert,
      modal:document.querySelector('#modal').open,
      scan:document.querySelector('#modal-body .muted')?.textContent,
      message:document.querySelector('#message').textContent,
    })`);
    throw new Error('Tempo esgotado em ' + condition+' '+JSON.stringify(status));
  };
  const click = selector => run(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const snap = async name => {
    await run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))');
    await delay(290);
    const frame = await wc.capturePage();
    fs.writeFileSync(path.join(home,name+'.png'),frame.toPNG());
  };
  await once(wc, 'did-finish-load');
  await until("document.querySelector('#version').textContent.length > 0");
  assert.equal(await run("document.querySelector('#version').textContent"), 'v' + require('../package.json').version);
  await until("document.querySelector('.recovery-list')");
  assert.equal(await run("document.querySelectorAll('.recovery-list .profile-row').length"),2);
  await click('.recovery-list > .primary');
  await until("document.querySelector('#job-list .failed')");
  assert.equal(await run("window.api.getSession().then(s=>s.tasks.length)"),1);
  await click('#clear');
  await click('#home');
  await click('#restore');
  await click('.recovery-list .profile-row button');
  await until("document.querySelector('#file-list .row')");
  assert.equal(await run("document.querySelector('#file-list .filename').textContent"),'Incompleta.png');
  await click('#remove-all');
  await click('#auto-folder');
  await run("document.querySelector('#toast').hidden=true");
  await run("document.querySelector('#mode').click();document.querySelector('.tool').click()");
  await until("!document.querySelector('#modal').open");
  assert(!fs.existsSync(path.join(recoveryRoot,'queue.jsonl')));
  // Janelas ocultas podem congelar uma transição no quadro intermediário.
  await wc.insertCSS('*,*::before,*::after{animation:none!important;transition:none!important}');
  const sharp = load('sharp');
  for (const [index,file] of samples.entries()) {
    await sharp(sample(index)).png().toFile(file);
  }
  for (const [width,height] of [[1280,820],[1024,700],[820,600]]) {
    win.setContentSize(width,height);
    await snap('inicio-'+width);
    const sizes = await run(`(()=>{
      const q=s=>document.querySelector(s);
      return { w:innerWidth,h:innerHeight, overflow:document.documentElement.scrollWidth-innerWidth,
        b:q('#convert-btn').getBoundingClientRect().bottom, fields:q('.options').scrollHeight-q('.options').clientHeight,
        cutoff:q('#select-files').scrollHeight-q('#select-files').clientHeight,
        font:document.fonts.check('14px Inter') };
    })()`);
    console.log(sizes);
    assert.equal(sizes.overflow,0);
    assert(sizes.b < sizes.h);
    assert.equal(sizes.cutoff,0);
    assert.equal(sizes.fields,0);
    assert(sizes.font);
  }
  win.setContentSize(1280,820);
  await click('#theme');
  await snap('escuro');
  assert.equal(await run("getComputedStyle(document.querySelector('.quick')).backgroundColor"),'rgb(33, 36, 49)');
  await click('#theme');
  await click('#all-modes');
  assert.equal(await run("document.querySelectorAll('.tool').length"),26);
  await snap('catalogo');
  await run(`(()=>{
    const search = document.querySelector('.search input');
    search.value = 'GIF'; search.dispatchEvent(new Event('input'));
    document.querySelector('.tool').click();
  })()`);
  await until("document.querySelector('#option-fps') !== null");
  await run(`(()=>{
    const preset = document.querySelector('#preset');
    preset.value='1'; preset.dispatchEvent(new Event('change'));
  })()`);
  assert.deepEqual(await run("[document.querySelector('#option-width').value,document.querySelector('#option-fps').value]"), ['720','15']);
  await click('#all-modes');
  await click('.tool');
  await click('#preferences');
  await run("document.querySelector('#parallel-limit').value='2';document.querySelector('#parallel-limit').dispatchEvent(new Event('change'))");
  await until("window.api.getSession().then(s=>s.parallel===2)");
  await click('#close');
  await click('#destination');
  await until("document.querySelector('#folder-name').textContent === 'Saída'");
  await click('#select-files');
  await until("document.querySelectorAll('#file-list img').length === 3");
  await click('#file-list .row:last-child .tools button');
  assert.equal(await run("document.querySelectorAll('#file-list .filename')[1].textContent"),'Horizonte.png');
  await until("document.querySelectorAll('#file-list img').length === 3");
  await click('[data-tab="dest"]');
  await run("const pfx=document.querySelector('#prefix');pfx.value='site-';pfx.dispatchEvent(new Event('input'))");
  await click('#sequence');
  await until("document.querySelector('#name-review').textContent.includes('site-Horizonte-002.webp')");
  await snap('destino');
  await run("pfx.value='';pfx.dispatchEvent(new Event('input'))");
  await click('#sequence');
  await click('[data-tab="basic"]');
  await snap('lote');
  await click('#file-list .compare');
  await until("document.querySelector('.split .after')?.naturalWidth > 0");
  assert.equal(fs.readdirSync(destination).length,0);
  await run("const cw=document.querySelector('#compare-width');for(const w of [560,460,360]){cw.value=w;cw.dispatchEvent(new Event('input'))}");
  await until("document.querySelector('.difference').textContent.includes('360 ×')");
  const prediction = await run("document.querySelector('.difference div:last-child strong').textContent");
  await snap('comparacao');
  assert.equal(await run(`(()=>{
    const slider=document.querySelector('.split input');
    slider.value=75;
    slider.dispatchEvent(new Event('input'));
    return slider.parentElement.style.getPropertyValue('--split');
  })()`),'75%');
  await click('#close');
  assert(await run("document.querySelector('#selection-info').textContent.includes('3 arquivos WebP')"));
  await click('#categories .docs');
  await click('.tool');
  assert.equal(await run("document.querySelector('#convert-btn span').textContent"),'Criar PDF');
  assert(await run("document.querySelector('#selection-info').textContent.includes('1 PDF · 3 páginas')"));
  await click('#mode');
  await click('.tool');
  await click('#history');
  await click('#pause');
  await until("!document.querySelector('#paused').hidden");
  await click('#home');
  await click('#convert-btn');
  await until("document.querySelectorAll('#job-list .pending').length === 3");
  assert.equal(fs.readdirSync(destination).length,0);
  await click('#pause');
  await until("document.querySelectorAll('#job-list .completed').length === 3");
  assert((await run("document.querySelector('#job-list .row:last-child small').textContent")).includes(prediction));
  assert.equal(fs.readdirSync(destination).length,3);
  for (const f of fs.readdirSync(destination)) {
    const metadata = await sharp(path.join(destination,f)).metadata();
    assert.equal(metadata.format,'webp');
  }
  await click('#home');
  files = [invalid];
  await click('#select-files');
  await until("!document.querySelector('#convert-btn').disabled");
  await click('#convert-btn');
  await until("document.querySelectorAll('#job-list .failed').length === 1");
  assert(await run("document.querySelector('#job-list .details small').textContent.includes('ler a imagem')"));
  assert(await run("Array.from(document.querySelectorAll('#job-list .action-set .text-btn')).every(btn=>btn.offsetHeight < 36)"));
  assert.equal(await run("document.querySelectorAll('#job-list .batch').length"),2);
  assert(await run("document.querySelectorAll('.batch')[1].textContent.includes('de saída')"));
  await snap('atividade');
  await click('button[data-filter="failed"]');
  assert.equal(await run("document.querySelectorAll('#job-list .row').length"),1);
  await click('#job-list .details');
  assert(await run("document.querySelector('dialog').open"));
  assert(await run("document.querySelector('dialog pre').textContent.length>0"));
  await click('#close');
  // Depois que a entrada é corrigida, repetir uma falha não reenvia o lote.
  fs.copyFileSync(samples[1],invalid);
  await click('.retry-batch');
  await until("document.querySelectorAll('#job-list .completed').length === 4");
  assert.equal(fs.readdirSync(destination).length,4);
  await click('#clear');
  await until("document.querySelectorAll('#job-list .row').length === 0");
  assert.equal(fs.readdirSync(destination).length,4);
  const key = (key,ctrlKey = true) =>
    run(`document.dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(key)},ctrlKey:${ctrlKey}}))`);
  await key('1');
  await key('k');
  assert.equal(await run("document.querySelectorAll('dialog .tool').length"),26);
  await click('#close');
  await key('F1',false);
  assert.equal(await run("document.querySelector('#dialog-title').textContent"),'Ajuda e atalhos');
  await click('#close');
  await key('2');
  assert(await run("!document.querySelector('#activity').hidden"));
  await key('1');
  const logo = path.join(home, 'Logo.png');
  await sharp({create:{width:64,height:64,channels:4,background:'#00000000'}})
    .composite([{input:{create:{width:32,height:32,channels:3,background:'black'}}}]).png().toFile(logo);
  files = [logo];
  await click('#select-files');
  await until("document.querySelector('#file-list .compare')");
  await click('#fields .segments button:nth-child(2)');
  assert.equal(await run("document.querySelector('#option-background').value"), '#ffffff');
  const setInput = (id,value) => run(`(()=>{
    const input = document.getElementById(${JSON.stringify(id)});
    input.value = ${JSON.stringify(value)};
    input.dispatchEvent(new Event('input'));
  })()`);
  await setInput('option-background','#00ff00');
  await click('#file-list .compare');
  await until("document.querySelector('.split .after')?.naturalWidth > 0");
  const data = await run("document.querySelector('.split .after').src.split(',')[1]");
  const preview = await sharp(Buffer.from(data,'base64')).raw().toBuffer();
  assert.ok(preview[0] < 10 && preview[1] > 245 && preview[2] < 10);
  await click('#close');
  await click('#convert-btn');
  await until("document.querySelector('#job-list .completed')");
  const jpg = await sharp(path.join(destination,'Logo.jpg')).raw().toBuffer();
  assert.deepEqual(jpg,preview);
  await key('1');
  await key('k');
  await click('.results .tool:last-child');
  const sheet = path.join(home, 'Grade.png');
  await sharp({create:{width:256,height:256,channels:3,background:'white'}})
    .composite(Array.from({length:16},(_,i)=>({
      input:{create:{width:64,height:64,channels:3,background:{r:15*i,g:255-15*i,b:45}}},
      left:64*(i%4),top:64*Math.floor(i/4),
    }))).png().toFile(sheet);
  files = [sheet];
  await click('#select-files');
  await until("document.querySelector('#sheet-summary').textContent.includes('Sem JSON')");
  assert(await run("document.querySelector('#convert-btn').disabled"));
  await setInput('option-columns','3');
  await setInput('option-rows','4');
  assert(await run("document.querySelector('#sheet-summary').textContent.includes('dividir exatamente')"));
  assert(await run("document.querySelector('#convert-btn').disabled"));
  await setInput('option-columns','4');
  await setInput('option-fps','12');
  assert(await run("document.querySelector('#sheet-summary').textContent.includes('16 quadros de 64 × 64')"));
  await snap('previa-grade');
  await click('.sheet-player button');
  await until("document.querySelector('.sheet-player span').textContent.split(' ')[0]>1");
  await click('.sheet-player button');
  const frozen=await run("document.querySelector('.sheet-player span').textContent");
  await delay(150);
  assert.equal(await run("document.querySelector('.sheet-player span').textContent"),frozen);
  await click('.grid-modes button:last-child');
  assert.equal(await run("document.querySelector('#option-frameWidth').value"),'64');
  await click('#convert-btn');
  await until("document.querySelectorAll('#job-list .completed').length === 2");
  await key('1');
  fs.writeFileSync(path.join(home,'Grade.json'),JSON.stringify({frameWidth:64,frameHeight:64,frameCount:15,videoFps:24}));
  await click('#select-files');
  await until("document.querySelector('#sheet-summary').textContent.includes('JSON · 4 × 4')");
  assert.equal(await run("document.querySelector('#option-frameCount').value"),'15');
  assert.equal(await run("document.querySelector('#option-fps').value"),'24');
  await run("for(let i=0;i<14;i++) document.querySelector('.sheet-player button:nth-child(2)').click()");
  assert.equal(await run("document.querySelector('.sheet-player span').textContent"),'15 / 15');
  await click('.sheet-player button:nth-child(2)');
  assert.equal(await run("document.querySelector('.sheet-player span').textContent"),'1 / 15');
  await click('#remove-all');
  await key('k');
  await click('.tool');
  await click('#fields .segments button:first-child');
  await setInput('option-width','1920');
  await setInput('option-quality','85');
  await click('#profiles');
  await click('#profile-create');
  await setInput('profile-name','Fotos para meu site');
  await click('#profile-save');
  await until("document.querySelector('.profile-row')");
  await click('#close');
  await click('#reset');
  await click('.favorite');
  assert.deepEqual(await run("[document.querySelector('#option-width').value,document.querySelector('#option-quality').value]"),['1920','85']);
  assert(!fs.readFileSync(path.join(home,'.converter','config.json'),'utf8').includes('Grade.png'));
  await snap('favoritos');
  await setInput('option-quality','80');
  await click('#profiles');
  await click('.profile-row .text-btn');
  await setInput('profile-name','Perfil renomeado');
  await click('#modal .toggle:last-of-type input');
  await click('#profile-save');
  await until("document.querySelector('.profile-row strong')?.textContent.includes('renomeado')");
  // Recria a interface e obtém outra sessão do processo principal.
  const reloaded = once(wc,'did-finish-load');
  wc.reload();
  await reloaded;
  await wc.insertCSS('*,*::before,*::after{animation:none!important;transition:none!important}');
  wc.setBackgroundThrottling(false);
  await until("document.querySelector('.favorite')?.textContent.includes('renomeado')");
  assert.equal(await run("document.querySelectorAll('#file-list .row').length"),0);
  await click('.favorite');
  assert.deepEqual(await run("[document.querySelector('#option-width').value,document.querySelector('#option-quality').value]"),['1920','80']);
  await click('#destination');
  await until("document.querySelector('#folder-name').textContent === 'Saída'");
  await click('#profiles');
  await click('.profile-row button:last-child');
  await click('.profile-actions .primary');
  await until("document.querySelector('#profile-create') && !document.querySelector('.favorite')");
  await click('#close');
  // O lote grande tem duas falhas reais, que só são corrigidas antes da repetição.
  await key('2');
  await click('#clear');
  await until("document.querySelectorAll('#job-list .row').length===0");
  await key('1');
  files = Array.from({length:50},(_,i)=>path.join(home,'lote-'+i+'.png'));
  for (const [i,file] of files.entries()) {
    if (i===3 || i===47) fs.writeFileSync(file,'inválido');
    else fs.copyFileSync(logo,file);
  }
  await click('#select-files');
  await until("document.querySelectorAll('#file-list .row').length===50");
  await click('#convert-btn');
  await until("document.querySelectorAll('#job-list .completed').length===48 && document.querySelector('.retry-batch')");
  assert.equal(await run("document.querySelectorAll('#job-list .failed').length"),2);
  for (const i of [3,47]) fs.copyFileSync(logo,files[i]);
  await click('.retry-batch');
  await until("document.querySelectorAll('#job-list .completed').length===50");
  assert.equal(await run("document.querySelectorAll('#job-list .row').length"),52);
  assert.equal(await run("document.querySelectorAll('#job-list .batch').length"),2);
  assert.equal(fs.readdirSync(destination).filter(name=>name.startsWith('lote-')).length,50);
  await key('1');
  await click('#reset');
  folderChoice=path.join(home,'Pasta');
  fs.mkdirSync(path.join(folderChoice,'sub'),{recursive:true});
  fs.copyFileSync(logo,path.join(folderChoice,'foto.png'));
  fs.copyFileSync(samples[0],path.join(folderChoice,'sub','foto.png'));
  fs.writeFileSync(path.join(folderChoice,'nota.txt'),'teste');
  await click('#folder-pick');
  await until("document.querySelector('#modal[open] #scan-start:enabled') && !document.querySelector('#workspace').inert");
  await click('#scan-start');
  await until("!document.querySelector('#modal').open && document.querySelectorAll('#file-list .row').length===2");
  assert.match(await run("document.querySelector('#message').textContent"),/2 aceitos.*1 ignorados/);
  await until("document.querySelector('.output-name.warning')");
  await click('#file-list .remove');
  await until("document.querySelector('#result-view img')?.naturalWidth");
  await run("document.querySelector('#preset').value='3';document.querySelector('#preset').dispatchEvent(new Event('change'))");
  await until("document.querySelector('#result-view p')?.textContent.includes('Dentro da meta')");
  assert(await run("!document.querySelector('#convert-btn').disabled"));
  await run("document.querySelector('#toast').hidden=true");
  await snap('otimizar');
  await click('#view-toggle');
  assert(await run("document.querySelector('#result-view').hidden"));
  await click('#remove-all');
  const pdfs=[];
  for(let i=0;i<2;i++){
    const pdf=await load('pdf-lib').PDFDocument.create();
    for(const n of [0,1]) pdf.addPage([220+i*10+n,300]).drawText('Folha '+i+'-'+n,{x:12,y:100,size:14});
    const file=path.join(home,'doc'+i+'.pdf');
    fs.writeFileSync(file,await pdf.save());
    pdfs.push(file);
  }
  files=pdfs;
  await click('#mode');
  await run("Array.from(document.querySelectorAll('.tool')).find(x=>x.title==='Organizar PDFs').click()");
  await click('#select-files');
  await until("document.querySelectorAll('.page-card').length===4");
  await run("document.querySelector('.page-card').dispatchEvent(new KeyboardEvent('keydown',{altKey:true,key:'ArrowRight'}))");
  await setInput('page-to','3');
  await delay(700);
  await snap('paginas');
  await click('#convert-btn');
  await until("document.querySelector('#job-list .row')?.dataset.status==='completed' && document.querySelector('#job-list .row .filename')?.textContent.includes('doc0')");
  const result=await load('pdf-lib').PDFDocument.load(fs.readFileSync(path.join(destination,'doc0_editado.pdf')));
  assert.deepEqual(result.getPages().map(p=>p.getWidth()),[221,220,230]);
  assert(!fs.existsSync(path.join(recoveryRoot,'queue.jsonl')));
  await key('1');
  app.emit('second-instance',{},[process.execPath,'--uc-open','image',samples[0],samples[1],pdfs[0]]);
  await until("document.querySelectorAll('#file-list .row').length===2");
  assert.equal(await run("document.querySelector('#mode span').textContent"),'Converter imagem');
  assert.equal(await run("window.api.getSession().then(s=>s.tasks.filter(t=>t.status==='running'||t.status==='pending').length)"),0);
  await click('#remove-all');
  async function chooseMode(title,paths){
    await click('#mode');
    await run("Array.from(document.querySelectorAll('.tool')).find(x=>x.title==="+JSON.stringify(title)+").click()");
    files=paths;
    await click('#select-files');
  }
  await chooseMode('Vetorizar contornos',[logo]);
  await until("document.querySelector('#trace-view img')?.naturalWidth");
  await setInput('option-detail','80');
  await until("document.querySelector('#trace-view p')?.textContent.includes('80 px')");
  await click('#remove-all');
  const media=path.join(home,'vídeo.mp4');
  const wave=path.join(home,'onda.wav');
  const ff=load('./infra/binaryPaths').resolveFfmpegPath();
  require('node:child_process').execFileSync(ff,['-v','error','-f','lavfi','-i','testsrc2=s=320x180:d=3','-f','lavfi','-i','sine=d=3','-c:v','libx264','-c:a','aac',media,'-map','1:a',wave],{windowsHide:true,timeout:60000});
  for(const [title,input,tag] of [['Converter vídeo',media,'video'],['Converter áudio',wave,'audio']]){
    await chooseMode(title,[input]);
    await until("document.querySelector('#media-view "+tag+"')?.readyState>=1");
    await run("document.querySelector('#media-view "+tag+"').muted=true");
    await setInput('option-startSec','0.4');
    await setInput('option-endSec','1.2');
    await click('.clip-actions button:last-child');
    await until("document.querySelector('#media-view "+tag+"').currentTime>0.55");
    await until("document.querySelector('#media-view "+tag+"').paused");
    if(tag==='audio') assert(await run("document.querySelector('.clip-track img').naturalWidth>0"));
    await snap('corte-'+tag);
    await click('#remove-all');
  }
  await chooseMode('Converter imagem',[samples[1],samples[2]]);
  await until("document.querySelectorAll('#file-list .row').length===2");
  await click('#fields .segments button:first-child');
  await setInput('option-width','128');
  await click('[data-tab="dest"]');
  await setInput('prefix','fluxo-');
  await click('#automation');
  await setInput('flow-name','Site');
  await click('#flow-save');
  await until("document.querySelector('.flow-row')");
  await click('.flow-row .clip-actions button');
  const completedFlows="window.api.getSession().then(s=>s.tasks.filter(t=>t.options.flowName==='Site' && t.status==='completed').length)";
  await until(completedFlows+".then(n=>n===2)");
  const output=await run("window.api.getSession().then(s=>s.tasks.find(t=>t.options.flowName==='Site' && t.inputPaths[0].endsWith('Montanha.png')).resultPaths[0])");
  assert.equal(path.basename(output),'fluxo-Montanha.webp');
  assert.equal((await sharp(output).metadata()).width,128);
  await click('#automation');
  await click('.flow-row .clip-actions button:nth-child(2)');
  await until("document.querySelector('.watch-state strong')?.textContent.includes('Monitorando')");
  await click('.watch-state .clip-actions button');
  await until("document.querySelector('.watch-state strong')?.textContent.includes('Pausado')");
  fs.copyFileSync(samples[0],path.join(folderChoice,'nova.png'));
  await click('.watch-state .clip-actions button');
  await until(completedFlows+".then(n=>n===3)");
  assert.deepEqual(fs.readdirSync(monitorOut),['fluxo-nova.webp']);
  await until("document.querySelector('.watch-state small')?.textContent.startsWith('1 ')");
  await snap('fluxos');
  await click('.watch-state .clip-actions button:nth-child(2)');
  await until("!document.querySelector('.watch-state strong')");
  await click('#close');
  const update=action=>run('window.api.update('+JSON.stringify(action)+')');
  assert.equal((await update({action:'status'})).automatic,false);
  assert.equal(networkChecks,0);
  await click('#preferences');
  await click('[title="Atualizações"]');
  await until("document.querySelector('.update-panel input')");
  await click('[title="Verificar agora"]');
  await until("document.querySelector('.update-panel').textContent.includes('offline')");
  await click('.update-panel input');
  await until("document.querySelector('.update-panel input')?.checked");
  assert.equal((await update({action:'status'})).automatic,true);
  simulateRelease=true;
  await click('[title="Verificar agora"]');
  await until("document.querySelector('[title=\"Adiar um dia\"]')");
  await click('[title="Adiar um dia"]');
  await until("!document.querySelector('#modal').open");
  simulateRelease=false;
  assert.equal((await update({action:'status'})).deferred,true);
  assert.equal((await update({action:'auto',enabled:false})).automatic,false);
  const afterFlow=once(wc,'did-finish-load');
  wc.reload();
  await afterFlow;
  await until("document.querySelector('#version').textContent.length>0");
  assert.equal((await update({action:'status'})).deferred,true);
  await click('#automation');
  await until("document.querySelector('.flow-row strong')?.textContent==='Site'");
  assert.equal(networkChecks,2);
  assert.deepEqual(errors,[]);
  console.log('OK · interface, perfis, miniaturas, fila e saídas');
}
console.log('Perfil de teste:',home);
const timeout = setTimeout(() => app.exit(2), 180000);
test().then(() => { clearTimeout(timeout); app.exit(0); }).catch(e => { console.error(e); app.exit(1); });
