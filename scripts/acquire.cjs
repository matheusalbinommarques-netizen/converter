'use strict';
// Executado pelo Node no preparo local e pelo processo principal do Electron na edição pública.
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const {createHash,randomUUID} = require('node:crypto');
const {promisify} = require('node:util');
const exec = promisify(require('node:child_process').execFile);
const engines = require('./engines.json');
const packages = ['extractor','ghostscript','native','ffmpeg','office'];
const nativePath = 'app.asar.unpacked/node_modules/@img/sharp-win32-x64/lib';
const nameOf = entry => path.basename(new URL(entry.url).pathname);
const run = (exe,args) => exec(exe,args,{windowsHide:true,timeout:900000});
const system = exe => path.join(process.env.SystemRoot,'System32',exe);

async function digest(file) {
  const hash=createHash('sha256');
  for await(const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
async function verify(file, expected) {
  if(await digest(file)!==expected) throw Error('SHA-256 divergente em '+path.basename(file));
}
async function acquire(key, target, offline) {
  const entry=engines[key],name=nameOf(entry);
  if(!/^https:\/\//.test(entry.url) || !/^[\da-f]{64}$/.test(entry.sha256)) throw Error('Origem inválida: '+key);
  await fsp.mkdir(target,{recursive:true});
  const file=path.join(target,name);
  if(fs.existsSync(file)){
    await verify(file,entry.sha256);
    return file;
  }
  const temp=file+'.'+randomUUID()+'.part';
  try {
    if(offline){
      try {await fsp.copyFile(path.join(offline,name),temp,fs.constants.COPYFILE_EXCL);}
      catch(e){if(e.code==='ENOENT') throw Error('Falta o arquivo '+name+' na pasta escolhida.');throw e;}
    } else {
      await run(system('curl.exe'),['--disable','--fail','--silent','--show-error','--location','--proto','=https',
        '--proto-redir','=https','--retry','2','--output',temp,entry.url]);
    }
    await verify(temp,entry.sha256);
    await fsp.rename(temp,file);
    return file;
  } finally { await fsp.rm(temp,{force:true}); }
}
async function collect(dir, offline, report=()=>{}, keys=packages){
  const files={};
  for(const key of keys){
    report((offline?'Conferindo ':'Obtendo ')+nameOf(engines[key]));
    files[key]=await acquire(key,dir,offline);
  }
  return files;
}
async function extractMSI(file,dir){
  for(let i=0;;i++){
    try {return await run(system('msiexec.exe'),['/a',file,'/qn','/norestart','TARGETDIR='+dir]);}
    catch(e){
      if(e.code!==1618 || i>=12) throw e;
      await new Promise(resolve=>setTimeout(resolve,5000));
    }
  }
}
async function extractGS(files,tmp,out){
  const tool=path.join(tmp,'7zip');
  await extractMSI(files.extractor,tool);
  const seven=path.join(tool,'Files','7-Zip','7z.exe');
  const names=Object.keys(engines.ghostscript.files);
  await run(seven,['e',files.ghostscript,'-o'+out,'-y',...names.map(n=>'bin/'+n)]);
  for(const name of names) await verify(path.join(out,name),engines.ghostscript.files[name]);
  return seven;
}
async function extract(files,tmp,report){
  const stage=path.join(tmp,'staged');
  const gs=path.join(stage,'gs');
  report('Preparando o Ghostscript');
  const seven=await extractGS(files,tmp,gs);
  report('Preparando Sharp e libvips');
  const native=path.join(stage,'native');
  await run(seven,['e',files.native,'-o'+tmp,'-y']);
  const tar=path.join(tmp,nameOf(engines.native).replace(/\.tgz$/,'.tar'));
  const names=Object.keys(engines.native.files);
  await run(seven,['e',tar,'-o'+native,'-y',...names.map(n=>'package/lib/'+n)]);
  for(const name of names) await verify(path.join(native,name),engines.native.files[name]);
  report('Preparando o FFmpeg e o FFprobe');
  const ff=path.join(stage,'ffmpeg');
  const prefix='ffmpeg-'+engines.ffmpeg.version+'-full_build-shared/';
  await run(seven,['e',files.ffmpeg,'-o'+ff,'-y',...['LICENSE','README.txt','bin/ffmpeg.exe','bin/ffprobe.exe','bin/*.dll'].map(n=>prefix+n)]);
  report('Preparando o LibreOffice. Esta etapa pode levar alguns minutos.');
  const lo=path.join(stage,'lo','App','libreoffice');
  await fsp.mkdir(lo,{recursive:true});
  await extractMSI(files.office,lo);
  // A cópia administrativa permanece no computador do usuário, com fontes, avisos e DLLs do próprio MSI.
  for(const dll of await fsp.readdir(path.join(lo,'System64'))){
    if(dll.endsWith('.dll')) await fsp.copyFile(path.join(lo,'System64',dll),path.join(lo,'program',dll));
  }
  await fsp.rm(path.join(lo,nameOf(engines.office)),{force:true});
  for(const file of ['lo/App/libreoffice/program/soffice.bin','lo/App/libreoffice/LICENSE.html',
    'lo/App/libreoffice/license.txt','lo/App/libreoffice/NOTICE','ffmpeg/ffmpeg.exe','ffmpeg/ffprobe.exe','ffmpeg/LICENSE']){
    if(!(await fsp.stat(path.join(stage,file))).size) throw Error('Componente ausente: '+file);
  }
  return stage;
}
const signature=createHash('sha256').update(JSON.stringify(engines)).digest('hex');
const stamp='uc-runtime-'+signature+'.json';
function targets(resources){
  const bin=path.join(resources,'bin','win');
  return {native:path.join(resources,nativePath),gs:path.join(bin,'gs'),ffmpeg:path.join(bin,'ffmpeg'),lo:path.join(bin,'lo')};
}
function ready(resources){
  const dest=targets(resources);
  return fs.existsSync(path.join(resources,stamp)) &&
    Object.keys(engines.native.files).every(n=>fs.existsSync(path.join(dest.native,n))) &&
    Object.keys(engines.ghostscript.files).every(n=>fs.existsSync(path.join(dest.gs,n))) &&
    ['ffmpeg.exe','ffprobe.exe'].every(n=>fs.existsSync(path.join(dest.ffmpeg,n))) &&
    fs.existsSync(path.join(dest.lo,'App/libreoffice/program/soffice.bin'));
}
async function runtimeInventory(resources){
  const dest=targets(resources),files=[];
  for(const [component,dir] of Object.entries(dest)){
    const names=await fsp.readdir(dir,{recursive:true});
    for(const name of names.sort()){
      if(!/\.(dll|exe|node|bin|ttf|otf|dic|aff|xcu)$/i.test(name) && !/(^|[\\/])(licen[cs]e|notice|copying)(\.|$)/i.test(name)) continue;
      const file=path.join(dir,name);
      if(!(await fsp.stat(file)).isFile()) continue;
      files.push({component,path:path.relative(resources,file).replaceAll('\\','/'),sha256:await digest(file)});
    }
  }
  return files;
}
async function provision(resources,offline,report=()=>{}){
  if(ready(resources)) return;
  const tmp=await fsp.mkdtemp(path.join(resources,'.uc-setup-'));
  try {
    const files=await collect(path.join(tmp,'cache'),offline,report);
    const stage=await extract(files,tmp,report);
    report('Finalizando a preparação');
    for(const [key,dir] of Object.entries(targets(resources))){
      const from=path.join(stage,key);
      if(!fs.existsSync(dir)){
        await fsp.mkdir(path.dirname(dir),{recursive:true});
        await fsp.rename(from,dir);
        continue;
      }
      if(key==='lo' || key==='ffmpeg'){
        // Um destino anterior pode ser uma instalação parcial. Preserve arquivos alheios.
        await fsp.cp(from,dir,{recursive:true});
      } else {
        for(const name of await fsp.readdir(from)) await fsp.copyFile(path.join(from,name),path.join(dir,name));
      }
    }
    await fsp.mkdir(path.join(resources,'third-party'),{recursive:true});
    const inventory=await runtimeInventory(resources);
    await fsp.writeFile(path.join(resources,'third-party','installed.json'),JSON.stringify(inventory,null,2));
    await fsp.writeFile(path.join(resources,stamp),JSON.stringify({signature,archives:packages.map(k=>engines[k].sha256)}));
  } finally {await fsp.rm(tmp,{recursive:true,force:true,maxRetries:5});}
}
module.exports={runtimeInventory,acquire,collect,extractGS,provision,ready,targets,verify,digest,nameOf,packages,nativePath};
