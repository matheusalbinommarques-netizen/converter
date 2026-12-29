'use strict';
// Electron oculto e diálogos sintéticos. Execute em processos novos por limite.
const {app,BrowserWindow,dialog}=require('electron');
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {once}=require('node:events');
const sharp=require('sharp');
const home=fs.mkdtempSync(path.join(os.tmpdir(),'uc-bench-'));
Object.assign(process.env,{USERPROFILE:home,HOME:home,TEMP:home,TMP:home,NODE_ENV:'production'});
app.setPath('userData',path.join(home,'profile'));
app.disableHardwareAcceleration();
const limit=Number(process.argv[2]||1);
const pdf=process.argv[3]==='pdf';
require('../core/configService').updateConfig({parallelImages:limit});
const outputDir=path.join(home,'saida');
const files=Array.from({length:pdf?36:1000},(_,i)=>path.join(home,'foto-'+i+'.png'));
BrowserWindow.prototype.show=function(){};
dialog.showOpenDialog=async (_,o)=>({canceled:false,filePaths:o.properties.includes('openDirectory')?[outputDir]:files});
dialog.showErrorBox=(_,msg)=>{console.error(msg);app.exit(1)};
const created=once(app,'browser-window-created');
require('../main');
async function main(){
  const [,win]=await created;
  const wc=win.webContents;
  wc.setBackgroundThrottling(false);
  const run=code=>wc.executeJavaScript(code);
  await once(wc,'did-finish-load');
  const w=pdf?1400:256;
  const data=Buffer.alloc(w*w*3);
  for(let i=0;i<data.length;i++) data[i]=(i*21+(i>>9))%256;
  await sharp(data,{raw:{width:w,height:w,channels:3}}).png().toFile(files[0]);
  for(const f of files.slice(1)) fs.linkSync(files[0],f);
  if(pdf) await run("document.querySelector('#categories .docs').click();document.querySelector('.tool').click()");
  await run("document.querySelector('#destination').click();document.querySelector('#select-files').click()");
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  while(!await run("document.querySelector('#file-count').textContent.startsWith('"+files.length+" ')")) await wait(50);
  const times=[];
  let peak=0,peakMain=0;
  const sample=()=>{
    peak=Math.max(peak,app.getAppMetrics().reduce((s,p)=>s+p.memory.workingSetSize,0));
    peakMain=Math.max(peakMain,process.memoryUsage.rss());
  };
  const timer=setInterval(sample,100);
  const start=performance.now();
  await run("window.finished=false;window.api.onQueueEvent(({type})=>{if(type==='idle')window.finished=true});document.querySelector('#convert-btn').click()");
  let n=0;
  while(true){
    const t=performance.now();
    const done=await run((pdf?"document.querySelector('#"+(n++%2?'history':'home')+"').click();":"")+"document.querySelector('#title').getBoundingClientRect();window.finished");
    times.push(performance.now()-t);
    if(done) break;
    await wait(40);
  }
  clearInterval(timer);
  times.sort((a,b)=>a-b);
  const count=fs.readdirSync(outputDir).length;
  console.log(JSON.stringify({pdf,limit,count,ms:Math.round(performance.now()-start),mainMiB:Math.round(peakMain/1048576),
    totalMiB:Math.round(peak/1024),samples:times.length,p95:Math.ceil(times[Math.floor(times.length*.95)]),max:Math.ceil(times.at(-1))}));
  if(count!==(pdf?1:1000)) throw Error('Saídas incompletas');
}
setTimeout(()=>app.exit(2),300000);
main().then(()=>app.exit(0)).catch(e=>{console.error(e);app.exit(1)});
