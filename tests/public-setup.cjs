'use strict';
// Exercita o código empacotado em perfil descartável, sem diálogos nativos ou rede.
const {app,BrowserWindow,dialog}=require('electron');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {createRequire}=require('node:module');
const vm=require('node:vm');
const resources=require('./bundle-path.cjs')();
const home=path.join(path.dirname(resources),'..','public-test-profile');
app.setPath('userData',home);
app.disableHardwareAcceleration();
BrowserWindow.prototype.show=()=>{};
let prompts=0,folders=0;
dialog.showMessageBox=async (...args)=>{
  const options=args.at(-1);
  if(options.type==='error') throw Error(options.detail);
  assert.equal(++prompts,1);
  return {response:1};
};
dialog.showOpenDialog=async()=>{
  folders++;
  return {canceled:false,filePaths:[path.resolve(process.argv[process.argv.indexOf('--offline')+1])]};
};
app.whenReady().then(async()=>{
  const root=path.join(resources,'app.asar');
  const load=createRequire(path.join(root,'package.json'));
  const entry=load.resolve('./infra/firstRun');
  const start={exports:{}};
  vm.runInThisContext('(function(module,require,process){\n'+fs.readFileSync(entry,'utf8')+'\n})',{filename:entry})
    (start,createRequire(entry),{resourcesPath:resources});
  let launches=0;
  app.on('window-all-closed',()=>{});
  assert(load('./package.json').acquireEngines);
  for(let i=0;i<2;i++) await start.exports(()=>{launches++;});
  assert.deepEqual([prompts,folders,launches],[1,1,2]);
  assert(load('sharp').versions.vips);
  console.log('OK · preparo offline e segunda abertura sem novo download');
  app.exit(0);
}).catch(e=>{console.error(e);app.exit(1);});
