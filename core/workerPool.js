'use strict';
const path=require('node:path');
const entry=path.join(__dirname,'worker.js');
function start() {
  if (process.versions.electron) return require('electron').utilityProcess.fork(entry,[],{serviceName:'Conversão local'});
  return require('node:child_process').fork(entry,[],{windowsHide:true});
}
// O pai guarda os temporários e publica as saídas apenas após receber a resposta.
class WorkerPool {
  constructor() { this.free=[]; }
  create(){
    const child=start();
    const slot={child};
    const exit=()=>{
      this.free=this.free.filter(s=>s!==slot);
      slot.dead=true;
      slot.finish?.({error:'O processo de conversão foi interrompido. Tente novamente.'});
    };
    child.on('exit',exit);
    child.on('error',exit);
    child.on('message',reply=>slot.finish?.(reply));
    return slot;
  }
  run(job,signal){
    signal.throwIfAborted();
    const slot=this.free.pop() || this.create();
    const {child}=slot;
    return new Promise((resolve,reject)=>{
      const abort=()=>child.kill();
      const timer=setTimeout(()=>child.kill(),30*60*1000);
      signal.addEventListener('abort',abort,{once:true});
      slot.finish=({value,error,code})=>{
        if (signal.aborted && !slot.dead) return;
        clearTimeout(timer);
        signal.removeEventListener('abort',abort);
        slot.finish=null;
        if (!slot.dead) this.free.push(slot);
        if (signal.aborted) reject(signal.reason);
        else if (error) reject(Object.assign(Error(error),{code}));
        else resolve(value);
      };
      try {
        if(child.postMessage) child.postMessage(job);
        else child.send(job);
      } catch(e) { slot.dead=true; child.kill(); slot.finish({error:e.message}); }
    });
  }
  close(){
    for(const slot of this.free.splice(0)) slot.child.kill();
  }
}
module.exports={WorkerPool};
