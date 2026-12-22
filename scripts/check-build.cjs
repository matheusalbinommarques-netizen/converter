'use strict';
// Verificação local e somente de leitura após npm run dist ou npm run dist:dir.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const requireBuilder = createRequire(require.resolve('app-builder-lib/package.json'));
const asar = requireBuilder('@electron/asar');
const root = path.resolve(__dirname,'..');
const pkg = require('../package.json');
const dist = path.resolve(root,pkg.build.directories.output);
const folder = path.join(dist,'win-unpacked');
const resources = path.join(folder,'resources');
const archive = path.join(resources,'app.asar');
const withInstaller = process.argv.includes('--installer');

function inventory(dir) {
  let files = 0, bytes = 0;
  for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
    const file = path.join(dir,entry.name);
    if (entry.isDirectory()) {
      const sub = inventory(file);
      files += sub.files;
      bytes += sub.bytes;
    } else if (entry.isFile()) {
      files++;
      bytes += fs.statSync(file).size;
    }
  }
  return { files, bytes };
}
async function check() {
  assert(fs.statSync(path.join(folder,pkg.build.productName+'.exe')).size>0,'Aplicativo vazio');
  const packed = asar.listPackage(archive);
  assert(!packed.some(p=>/\.exe$/i.test(p)),'Executável duplicado dentro do ASAR');
  assert(!fs.existsSync(path.join(resources,'app','bin')),'Árvore bin duplicada');
  const files = ['index.html','main.js','preload.js','logo/converter.svg','logo/converter.ico'];
  for (const dir of ['core','infra','ui']) {
    for (const name of fs.readdirSync(path.join(root,dir),{recursive:true})) {
      const file = path.join(dir,name);
      if (file !== path.join('infra','pdfConverter.js') && fs.statSync(path.join(root,file)).isFile()) files.push(file);
    }
  }
  for (const file of files) {
    const source = fs.readFileSync(path.join(root,file));
    assert(asar.extractFile(archive,path.normalize(file)).equals(source),'Divergência em ' + file);
  }
  const bin = path.join(resources,'bin','win');
  for (const file of ['ffmpeg/ffmpeg.exe','ffmpeg/ffprobe.exe','gs/gsdll64.dll','gs/gswin64c.exe',
    'lo/App/libreoffice/program/soffice.exe']) {
    assert(fs.statSync(path.join(bin,file)).size>0,'Motor vazio em ' + file);
  }
  console.log('Arquivos do projeto conferidos no ASAR',files.length);
  console.log('Aplicativo',inventory(folder));
  for (const part of ['ffmpeg','gs','lo']) console.log(part,inventory(path.join(bin,part)));
  if (!withInstaller) return;
  const filename = pkg.build.win.artifactName.replace('$'+'{version}',pkg.version);
  const installer = path.join(dist,filename);
  const manifest = fs.readFileSync(path.join(dist,'latest.yml'),'utf8');
  const sha512 = createHash('sha512');
  const sha256 = createHash('sha256');
  for await (const chunk of fs.createReadStream(installer)) {
    sha512.update(chunk);
    sha256.update(chunk);
  }
  assert(manifest.includes('sha512: '+sha512.digest('base64')),'O instalador diverge do manifesto');
  console.log('Instalador',fs.statSync(installer).size,'bytes');
  console.log('SHA-256',sha256.digest('hex'));
}
check().catch(error=>{ console.error(error.message); process.exitCode=1; });
