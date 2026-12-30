'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {CONFIG_DIR} = require('./configService');
const {modes,optionsFor,accepts} = require('../ui/catalog');

// Eventos curtos evitam reescrever mil entradas a cada conversão.
class Recovery {
  constructor(folder=CONFIG_DIR) {
    this.file=path.join(folder,'queue.jsonl');
    this.entries=new Map();
    try {
      for (const line of fs.readFileSync(this.file,'utf8').split('\n')) {
        if(!line) continue;
        try {
          const {id,status,job}=JSON.parse(line);
          if(job && Array.isArray(job.inputPaths) && job.inputPaths.length && Object.hasOwn(modes,job.kind)
            && job.inputPaths.every(f=>path.isAbsolute(f)&&accepts(job.kind,f))) {
            optionsFor(job.kind,job.options);
            this.entries.set(id,{...job,id,status:'pending'});
          } else if(status==='running' && this.entries.has(id)) this.entries.get(id).status='running';
          else this.entries.delete(id);
        } catch { /* Uma interrupção pode truncar a última linha. */ }
      }
    } catch(e) { if(e.code!=='ENOENT') this.unavailable=true; }
    this.saved=[...this.entries.values()];
  }
  save(lines) {
    try {
      if(!this.entries.size) fs.rmSync(this.file,{force:true});
      else {
        fs.mkdirSync(path.dirname(this.file),{recursive:true});
        fs.appendFileSync(this.file,'\n'+lines.map(line=>JSON.stringify(line)).join('\n'),{mode:0o600});
      }
    } catch { this.unavailable=true; }
  }
  add(tasks) {
    const lines=tasks.map(({id,batchId,kind,inputPaths,options})=>{
      const job={batchId,kind,inputPaths,options};
      this.entries.set(id,job);
      return {id,job};
    });
    this.save(lines);
  }
  update({id,status}){
    if (!this.entries.has(id)) return;
    if(status!=='running') this.entries.delete(id);
    this.save([{id,status}]);
  }
  dismiss(ids){
    const set=new Set(ids);
    this.saved=this.saved.filter(job=>!set.has(job.id));
    for(const id of set) this.entries.delete(id);
    this.save(ids.map(id=>({id,status:'discarded'})));
  }
}
module.exports={Recovery};
