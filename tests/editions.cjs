'use strict';
// Compara extração, volume e primeira conversão. Não instala nem altera o Windows.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createRequire}=require('node:module');
const asar=require('@electron/asar');
const {once}=require('node:events');
const run=(exe,args,opts={})=>execFileSync(exe,args,{windowsHide:true,stdio:'inherit',timeout:900000,...opts});
async function worker(root){
  const source=path.join(root,'src');
  const load=createRequire(path.join(source,'package.json'));
  Object.assign(process.env,{HOME:root,USERPROFILE:root,TMP:root,TEMP:root,NODE_ENV:'production'});
  process.resourcesPath=path.join(root,'resources');
  const {QueueManager}=load('./core/queueManager');
  const {createTask}=load('./core/taskTypes');
  const queue=new QueueManager();
  const input=path.join(root,'input.png');
  const task=createTask({kind:'image',inputPaths:[input],options:{outputDir:root,targetFormat:'webp'}});
  const idle=once(queue,'idle'),start=performance.now();
  queue.addTask(task);
  await idle;
  if(task.status!=='completed') throw Error(task.errorMessage);
  console.log('Primeira imagem, ms',Math.round(performance.now()-start),'bytes',task.outputBytes);
}
async function measure(source){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uc-editions-'));
  const exe=require('7zip-bin').path7za;
  try{
    for(const lite of [true,false]){
      const name=lite?'lite':'full';
      const archive=path.join(dir,name+'.7z'),dest=path.join(dir,name);
      run(exe,['a','-bd','-mx=3','-mtc=off','-mf=BCJ','-mtm=off','-mta=off',archive,'.',
        '-xr!__pycache__',...(lite?['-x!resources\\bin\\win\\lo']:[])],{cwd:source,stdio:'pipe'});
      const start=performance.now();
      run(exe,['x','-o'+dest,archive],{stdio:'pipe'});
      const elapsed=Math.round(performance.now()-start);
      if(fs.existsSync(path.join(dest,'resources/bin/win/lo'))===lite) throw Error('Edição inconsistente');
      let bytes=0,count=0;
      for(const file of fs.readdirSync(dest,{recursive:true})){
        const stat=fs.statSync(path.join(dest,file));
        if(stat.isFile()){bytes+=stat.size;count++;}
      }
      console.log({name,archive:fs.statSync(archive).size,extractMs:elapsed,bytes,count});
      asar.extractAll(path.join(dest,'resources/app.asar'),path.join(dest,'src'));
      await require('sharp')({create:{width:1920,height:1080,channels:3,background:'#6a4fcc'}}).png().toFile(path.join(dest,'input.png'));
      run(process.execPath,[__filename,'--worker',dest]);
    }
  }finally{
    if(path.dirname(dir)===path.resolve(os.tmpdir()) && path.basename(dir).startsWith('uc-editions-'))
      fs.rmSync(dir,{recursive:true,force:true,maxRetries:4});
  }
}
const job=process.argv[2]==='--worker'?worker(process.argv[3]):measure(path.resolve(process.argv[2]||'dist/p3/win-unpacked'));
job.catch(e=>{console.error(e.message);process.exitCode=1});
