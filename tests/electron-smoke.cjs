// Execute com npm run test:ui. A janela fica oculta. Somente os diálogos nativos
// de escolha de arquivo e diretório são substituídos por seleções descartáveis.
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
const bundle = process.argv.includes('--bundle');
const resources = path.resolve(__dirname,'../dist/novo-visual/win-unpacked/resources');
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
let files = samples;
dialog.showOpenDialog = async (_, options) => ({
  canceled: false, filePaths: options.properties.includes('openDirectory') ? [destination] : files,
});
const created = once(app, 'browser-window-created');
BrowserWindow.prototype.show = function () {};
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
    for (let i = 0; i < 100; i++) {
      if (await run(condition)) return;
      await delay(50);
    }
    throw new Error('Tempo esgotado em ' + condition);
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
  assert.equal(await run("document.querySelectorAll('.tool').length"),17);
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
  await click('#close');
  await click('#destination');
  await until("document.querySelector('#folder-name').textContent === 'Saída'");
  await click('#select-files');
  await until("document.querySelectorAll('#file-list img').length === 3");
  await click('#file-list .row:last-child .tools button');
  assert.equal(await run("document.querySelectorAll('#file-list .filename')[1].textContent"),'Horizonte.png');
  await until("document.querySelectorAll('#file-list img').length === 3");
  await snap('lote');
  await click('#file-list .compare');
  await until("document.querySelector('.split .after')?.naturalWidth > 0");
  assert.equal(fs.readdirSync(destination).length,0);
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
  await snap('atividade');
  await click('button[data-filter="failed"]');
  assert.equal(await run("document.querySelectorAll('#job-list .row').length"),1);
  await click('#job-list .details');
  assert(await run("document.querySelector('dialog').open"));
  assert(await run("document.querySelector('dialog pre').textContent.length>0"));
  await click('#close');
  // Depois que a entrada é corrigida, repetir uma falha não reenvia o lote.
  fs.copyFileSync(samples[1],invalid);
  await click('#job-list .action-set .text-btn');
  await until("document.querySelectorAll('#job-list .completed').length === 4");
  assert.equal(fs.readdirSync(destination).length,4);
  await click('#clear');
  await until("document.querySelectorAll('#job-list .row').length === 0");
  assert.equal(fs.readdirSync(destination).length,4);
  const key = (key,ctrlKey = true) =>
    run(`document.dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(key)},ctrlKey:${ctrlKey}}))`);
  await key('1');
  await key('k');
  assert.equal(await run("document.querySelectorAll('dialog .tool').length"),17);
  await click('#close');
  await key('F1',false);
  assert.equal(await run("document.querySelector('#dialog-title').textContent"),'Ajuda e atalhos');
  await click('#close');
  await key('2');
  assert(await run("!document.querySelector('#activity').hidden"));
  assert.deepEqual(errors,[]);
  console.log('OK · interface, perfis, miniaturas, fila e saídas');
}
console.log('Perfil de teste:',home);
const timeout = setTimeout(() => app.exit(2), 40000);
test().then(() => { clearTimeout(timeout); app.exit(0); }).catch(e => { console.error(e); app.exit(1); });
