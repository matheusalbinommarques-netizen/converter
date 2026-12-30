'use strict';
// Execute após dist:dir ou dist. O código das conversões vem do ASAR, em uma
// árvore temporária fora do checkout e sem acesso às dependências de desenvolvimento.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');
const { createRequire } = require('node:module');
const asar = require('@electron/asar');
const resources = require('./bundle-path.cjs')();
const run = (exe, args) => execFileSync(exe, args, {windowsHide:true, timeout:180000, encoding:'utf8'});

async function main(root) {
  const app = path.join(root, 'app');
  asar.extractAll(path.join(resources, 'app.asar'), app);
  assert.equal(JSON.parse(fs.readFileSync(path.join(app, 'package.json'))).version, require('../package.json').version);
  process.resourcesPath = resources;
  delete process.env.FFMPEG_PATH;
  Object.assign(process.env, {
    USERPROFILE:root, HOME:root, TEMP:root, TMP:root, APPDATA:root, LOCALAPPDATA:root,
    NODE_ENV:'production', PYTHONDONTWRITEBYTECODE:'1', PATH:path.join(process.env.SystemRoot,'System32'),
  });
  assert.equal(os.homedir(),root);
  process.chdir(root);
  const load = createRequire(path.join(app,'package.json'));
  const before = new Set(Object.keys(require.cache));
  const paths = load('./infra/binaryPaths');
  assert.equal(paths.BIN_ROOT,path.join(resources,'bin','win'));
  const ffmpeg = paths.resolveFfmpegPath(), ffprobe = paths.resolveFfprobePath();
  const office = paths.LIBREOFFICE_EXE;
  for (const exe of [ffmpeg,ffprobe,office]) assert.ok(exe.startsWith(paths.BIN_ROOT + path.sep));
  const { QueueManager, supportedKinds } = load('./core/queueManager');
  const { createTask } = load('./core/taskTypes');
  const { optionsFor, modes } = load('./ui/catalog');
  const sharp = load('sharp');
  const queue = new QueueManager();
  const outputDir = path.join(root, 'saída');
  const tested = new Set();
  async function convert(kind, inputs, values) {
    const options = { ...optionsFor(kind, values), outputDir };
    const task = createTask({ kind, inputPaths:inputs, options });
    const idle = once(queue,'idle');
    queue.addTask(task);
    await idle;
    assert.equal(task.status,'completed',kind + ' · ' + task.errorMessage);
    assert.ok(task.resultPaths.length);
    for (const file of task.resultPaths) {
      assert.equal(path.relative(outputDir,file).startsWith('..'), false);
      assert.ok(fs.statSync(file).size > 0);
      if (/\.(png|webp|gif)$/i.test(file)) assert.ok((await sharp(file).metadata()).width);
      if (/\.(mp4|mp3|wav)$/i.test(file))
        assert.ok(Number(run(ffprobe, ['-v','error','-show_entries','format=duration','-of','csv=p=0',file])) > 0);
      if (/\.pdf$/i.test(file)) assert.ok((await load('pdf-lib').PDFDocument.load(fs.readFileSync(file))).getPageCount());
      if (/\.docx$/i.test(file)) assert.equal(fs.readFileSync(file).subarray(0,2).toString(),'PK');
      if (/\.json$/i.test(file)) assert.ok(JSON.parse(fs.readFileSync(file)).frameCount);
      if (/\.svg$/i.test(file)) assert.match(fs.readFileSync(file,'utf8'), /<svg /);
    }
    tested.add(kind);
    console.log('OK',kind);
    return task.resultPaths[0];
  }
  const png = path.join(root,'amostra.png'), video = path.join(root,'vídeo.mp4');
  await sharp({create:{width:64,height:64,channels:4,background:'red'}}).png().toFile(png);
  run(ffmpeg,['-v','error','-f','lavfi','-i','testsrc2=size=160x90:rate=12:duration=1',
    '-f','lavfi','-i','sine=frequency=440:duration=1','-c:v','libx264','-c:a','aac',video]);
  const webp = await convert('image',[png]);
  const gif=path.join(root,'animacao.gif');
  await sharp(png).gif().toFile(gif);
  await convert('gif-sheet',[gif]);
  await convert('gif-frames',[gif]);
  await convert('icons',[png]);
  await convert('trace',[png],{threshold:240});
  await convert('pixel-art',[png]);
  await convert('atlas',[png,webp]);
  await convert('image-svg',[png]);
  const pdf = await convert('image-pdf',[png,webp]);
  await convert('pdf-image',[pdf]);
  await convert('ocr',[pdf]);
  await convert('spritesheet',[png,webp]);
  const sheet = await convert('video-spritesheet',[video],{width:64,frameCount:4});
  await convert('spritesheet-video',[sheet]);
  await convert('video-convert',[video]);
  await convert('video-gif',[video]);
  const audio = await convert('video-mp3',[video]);
  await convert('audio-convert',[audio],{targetFormat:'wav'});

  // Cria amostras de Office descartáveis usando só o motor empacotado.
  function sample(name, text, format) {
    const file = path.join(root,name);
    fs.writeFileSync(file,text);
    run(office,['-env:UserInstallation='+pathToFileURL(path.join(root,'perfil')).href,
      '--headless','--norestore','--convert-to',format,'--outdir',root,file]);
    const result = path.join(root,path.parse(name).name+'.'+format);
    assert.ok(fs.existsSync(result),'Não foi possível gerar ' + result);
    return result;
  }
  const docx = sample('carta.txt','Universal Converter','docx');
  const xlsx = sample('tabela.csv','valor\n123','xlsx');
  const pptx = sample('slides.fodp',`<?xml version="1.0" encoding="UTF-8"?>
    <office:document xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
     xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"
     office:mimetype="application/vnd.oasis.opendocument.presentation" office:version="1.2">
      <office:body><office:presentation><draw:page draw:name="Slide 1"/></office:presentation></office:body>
    </office:document>`,'pptx');
  const letter = await convert('docx-pdf',[docx]);
  await convert('pdf-docx',[letter]);
  await convert('pdf-organize',[letter,letter]);
  await convert('pdf-compress',[letter],{targetKB:500});
  await convert('pptx-pdf',[pptx]);
  await convert('pptx-image',[pptx]);
  await convert('xlsx-pdf',[xlsx]);
  await convert('xlsx-image',[xlsx]);
  assert.deepEqual(tested,new Set(supportedKinds));
  assert.deepEqual(tested,new Set(Object.keys(modes)));
  for (const file of Object.keys(require.cache)) {
    if (!before.has(file)) assert.ok(file.startsWith(app + path.sep),'Módulo externo ao pacote · '+file);
  }
  console.log(tested.size + ' operações verificadas com os motores do pacote.');
}
// O Windows bloqueia as DLLs do Sharp até o processo que as carregou encerrar.
if (process.argv[2] === '--worker') {
  main(process.argv[3]).catch(error => { console.error(error); process.exitCode = 1; });
} else {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'uc-operations-'));
  try {
    execFileSync(process.execPath, [__filename, '--worker', root, ...process.argv.slice(2)], {stdio:'inherit', windowsHide:true});
  } finally {
    fs.rmSync(root,{recursive:true,force:true,maxRetries:5});
  }
}
