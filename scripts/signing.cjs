'use strict';
// Assinatura externa em duas passagens. O NSIS precisa receber o aplicativo já assinado.
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {NtExecutable,NtExecutableResource,Resource}=require('resedit');
const {digest}=require('./acquire.cjs');
const pkg=require('../package.json');
const root=path.resolve(__dirname,'..');
const appName=pkg.build.productName+'.exe';
const setupName=pkg.build.win.artifactName.replace('$'+'{version}',pkg.version);
const dir=path.join(root,'dist','signpath');
const run=(exe,args,options={})=>execFileSync(exe,args,{cwd:root,stdio:'inherit',windowsHide:true,...options});

function build(folder,...args){
  const env={...process.env,CSC_IDENTITY_AUTO_DISCOVERY:'false'};
  for(const name of ['CSC_LINK','WIN_CSC_LINK','CSC_KEY_PASSWORD','WIN_CSC_KEY_PASSWORD']) delete env[name];
  run(process.execPath,[require.resolve('electron-builder/cli.js'),'--config','scripts/public-build.cjs',
    '--win','--x64','--publish','never','--config.directories.output='+folder,
    '--config.win.signExecutable=false','--config.buildVersion='+pkg.version,...args],{env});
}
function prepare(folder){
  build(folder,'--dir');
  // electron-builder usa a versão numérica como texto do produto no app e SemVer no NSIS.
  // Conserve o campo numérico e iguale a versão textual antes da primeira assinatura.
  const file=path.join(folder,'win-unpacked',appName);
  const exe=NtExecutable.from(fs.readFileSync(file));
  const res=NtExecutableResource.from(exe);
  const infos=Resource.VersionInfo.fromEntries(res.entries);
  if(!infos.length) throw Error('Recurso de versão ausente.');
  for(const info of infos){
    for(const lang of info.getAllLanguagesForStringValues()) info.setStringValues(lang,{ProductVersion:pkg.version});
    info.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  fs.writeFileSync(file,Buffer.from(exe.generate()));
}
function pack(folder){
  build(folder,'--prepackaged',path.join(folder,'win-unpacked'));
}
function check(...args){
  run('powershell.exe',['-NoProfile','-NonInteractive','-File','scripts/check-signature.ps1','-SignPath',...args]);
}
async function verifyPayload(folder){
  const tmp=fs.mkdtempSync(path.join(folder,'payload-'));
  try{
    run(require('7zip-bin').path7za,['e',path.join(folder,setupName),appName,'-o'+tmp,'-y','-bd'],{stdio:'pipe'});
    if(await digest(path.join(tmp,appName))!==await digest(path.join(folder,'win-unpacked',appName)))
      throw Error('O instalador contém outra cópia do aplicativo.');
  }finally{fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3});}
}
async function manifest(folder){
  const file=path.join(folder,setupName);
  const sha512=createHash('sha512');
  for await(const chunk of fs.createReadStream(file)) sha512.update(chunk);
  const value=sha512.digest('base64');
  const yml=path.join(folder,'latest.yml');
  const text=fs.readFileSync(yml,'utf8');
  if(!text.split(/\r?\n/).includes('path: '+setupName) || !text.split(/\r?\n/).includes('version: '+pkg.version)
     || text.match(/^\s*sha512: \S+/gm)?.length!==2) throw Error('Manifesto inesperado.');
  fs.writeFileSync(yml,text.replace(/^([ \t]*sha512: )\S+/gm,(_,prefix)=>prefix+value)
    .replace(/^([ \t]*size: )\d+/gm,(_,prefix)=>prefix+fs.statSync(file).size));
  fs.writeFileSync(path.join(folder,'SHA256SUMS.txt'),await digest(file)+'  '+setupName+'\n');
}
async function main(step){
  if(step==='unsigned'){
    const folder=path.join(root,'dist','public');
    prepare(folder);
    pack(folder);
    return;
  }
  if(step==='prepare') return prepare(dir);
  if(step==='package'){
    fs.copyFileSync(path.join(dir,'signed-app',appName),path.join(dir,'win-unpacked',appName));
    check('-ApplicationOnly');
    return pack(dir);
  }
  if(step==='finish'){
    fs.copyFileSync(path.join(dir,'signed-setup',setupName),path.join(dir,setupName));
    check();
    await verifyPayload(dir);
    await manifest(dir);
    return;
  }
  throw Error('Etapa inválida.');
}
if(require.main===module) main(process.argv[2]).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={prepare,pack,verifyPayload,manifest,appName,setupName};
