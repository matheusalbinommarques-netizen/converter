'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {promisify}=require('node:util');
const {execFile}=require('node:child_process');
const {accepts}=require('../ui/catalog');
const signature=s=>[s.dev,s.ino,s.size,s.mtimeMs,s.ctimeMs].join('/');
async function ready(file,stamp){
  // No Windows só abre se não houver um escritor com o arquivo ainda aberto.
  if(process.platform==='win32'){
    const shell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
    await promisify(execFile)(shell,['-NoProfile','-NonInteractive','-Command',
      '$ErrorActionPreference="Stop";$stream=[IO.File]::Open($env:UC_FILE,"Open","Read","Read");$stream.Dispose()'],
      {windowsHide:true,timeout:15000,env:{...process.env,UC_FILE:file}});
  }
  const stat=await fs.lstat(file);
  return stat.isFile() && signature(stat)===stamp;
}
class FolderMonitor {
  constructor(enqueue,{stableMs=2500,check=ready}={}){
    this.enqueue=enqueue;
    this.check=check;
    this.stableMs=stableMs;
    this.generation=0;
    this.stop();
  }
  stop(){
    clearInterval(this.timer);
    this.generation++;
    this.current=null;
    this.seen=new Map();
  }
  async start(input,output,flow,automatic=true){
    const [src,dest]=await Promise.all([fs.realpath(input),fs.realpath(output)]);
    for(const [a,b] of [[src,dest],[dest,src]]){
      const rel=path.relative(a,b);
      if(!rel || (!path.isAbsolute(rel) && rel!=='..' && !rel.startsWith('..'+path.sep)))
        throw Error('Escolha pastas independentes para evitar ciclos.');
    }
    const existing=await this.list(src);
    if(!(await fs.stat(dest)).isDirectory()) throw Error('Destino inválido.');
    this.stop();
    for(const [file,stamp] of existing) this.seen.set(file,{stamp,done:true});
    this.current={input:src,output:dest,flow,paused:false,count:0,error:''};
    if(automatic) this.timer=setInterval(()=>this.tick(),1000);
    return this.current;
  }
  async list(src){
    const entries=new Map();
    for(const entry of await fs.readdir(src,{withFileTypes:true})){
      if(!entry.isFile() || !accepts('image',entry.name)) continue;
      const file=path.join(src,entry.name);
      const stat=await fs.lstat(file).catch(e=>{if(e.code!=='ENOENT')throw e;});
      if(stat?.isFile() && stat.size>0) entries.set(file,signature(stat));
    }
    return entries;
  }
  async tick(now=Date.now()){
    const current=this.current,revision=this.generation;
    const stale=()=>revision!==this.generation || current.paused;
    if(!current || this.busy || stale()) return;
    this.busy=true;
    try{
      const entries=await this.list(current.input);
      if(stale()) return;
      for(const file of this.seen.keys()) if(!entries.has(file)) this.seen.delete(file);
      const batch=[];
      for(const [file,stamp] of entries){
        if(stale()) return;
        const old=this.seen.get(file);
        if(old?.stamp!==stamp){this.seen.set(file,{stamp,since:now});continue;}
        if(old.done || now-old.since<this.stableMs) continue;
        try{
          if(await this.check(file,stamp)) batch.push(file);
        }catch(e){
          old.since=now;
          current.error='Aguardando liberação de '+path.basename(file);
        }
      }
      if(!batch.length || stale()) return;
      await this.enqueue(batch,current,stale);
      if(revision!==this.generation) return;
      for(const file of batch) this.seen.get(file).done=true;
      current.count+=batch.length;
      current.error='';
    }catch(e){current.error=e.message;current.paused=true;}
    finally{this.busy=false;}
  }
}
module.exports={FolderMonitor,ready};
