const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const sharp=require('sharp');
const {PDFDocument}=require('pdf-lib');
const {plan,scan}=require('../core/batchPlan');
const {optionsFor}=require('../ui/catalog');
const {createTask}=require('../core/taskTypes');
function scratch(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uc-p2-'));
  t.mock.method(os,'homedir',()=>dir);
  for (const key of ['info','error']) t.mock.method(require('../infra/logger'),key,()=>{});
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  return dir;
}
const make=(w=100,h=80)=>sharp({create:{width:w,height:h,channels:3,background:'red'}});
test('prévia e publicação preservam colisões tardias e numeram pares juntos', async t=>{
  const dir=scratch(t);
  const {runWithStagedOutputs}=require('../infra/outputService');
  const files=['foto.png','outra.png'];
  const rename={prefix:'site-',suffix:'-azul',sequence:true};
  const old=path.join(dir,'site-foto-azul-001.json');
  fs.writeFileSync(old,'antigo');
  const [entry]=await plan('spritesheet',files,{},rename,dir);
  assert.equal(entry.collision,true);
  assert.deepEqual(entry.names,['site-foto-azul-001 (2).png','site-foto-azul-001 (2).json']);
  const race=path.join(dir,entry.names[1]);
  fs.writeFileSync(race,'externo');
  const run=conflict=>runWithStagedOutputs('spritesheet',{outputDir:dir,plannedName:entry.plannedName,conflict},async opts=>
    ['a.png','a.json'].map(n=>{const p=path.join(opts.outputDir,n);fs.writeFileSync(p,'novo');return p;}));
  await assert.rejects(run('fail'),/utilizado/);
  const result=await run('number');
  assert.equal(path.parse(result[0]).name,path.parse(result[1]).name);
  assert.equal(fs.readFileSync(old,'utf8'),'antigo');
  assert.equal(fs.readFileSync(race,'utf8'),'externo');
  await assert.rejects(plan('image',files,{targetFormat:'png'},{prefix:'../'},dir),/nome/);
  const seq=await plan('image',files,{targetFormat:'jpg'},{original:false,sequence:true},dir);
  assert.equal(seq[1].display,'002.jpg');
});
test('pastas com e sem subpastas e cancelamento sem seleção parcial',async t=>{
  const dir=scratch(t);
  fs.mkdirSync(path.join(dir,'sub'));
  for(let i=0;i<140;i++) fs.writeFileSync(path.join(dir,'sub',i+'.jpg'),'foto');
  fs.writeFileSync(path.join(dir,'raiz.txt'),'teste');
  const c=new AbortController();
  assert.equal((await scan([dir],false,c.signal)).files.length,1);
  assert.equal((await scan([dir],true,c.signal)).files.length,141);
  await assert.rejects(scan([dir],true,c.signal,()=>c.abort()),{name:'AbortError'});
});
test('remoção de GPS e orientação EXIF aplicada aos pixels',async t=>{
  const outputDir=scratch(t);
  const file=path.join(outputDir,'gps.jpg');
  await make().withMetadata({orientation:6}).withExifMerge({IFD3:{GPSLatitudeRef:'N',GPSLatitude:'20/1 10/1 0/1',GPSLongitudeRef:'W',GPSLongitude:'40/1 1/1 0/1'}}).jpeg().toFile(file);
  const meta=await sharp(file).metadata();
  assert.equal(meta.orientation,6);
  // O IFD0 contém a referência 0x8825 ao diretório GPS do JPEG de entrada.
  const gpsTag=Buffer.from([0x25,0x88,4,0,1,0,0,0]);
  assert(meta.exif.includes(gpsTag));
  const {convertImage}=require('../infra/imageConverter');
  for(const keepMetadata of [false,true]){
    const dest=await convertImage(file,{outputDir:path.join(outputDir,String(keepMetadata)),targetFormat:'jpg',keepMetadata});
    const after=await sharp(dest).metadata();
    assert.deepEqual([after.width,after.height],[80,100]);
    assert.equal(!!after.exif,keepMetadata);
    if(keepMetadata) assert(after.exif.includes(gpsTag));
    assert.ok(!after.orientation || after.orientation===1);
  }
});
test('otimização mede tamanho e respeita o piso de largura e qualidade',async t=>{
  const dir=scratch(t);
  const file=path.join(dir,'ruido.png');
  const bytes=Buffer.alloc(600*600*3);
  for(let i=0;i<bytes.length;i++) bytes[i]=(i*101+(i>>10))%256;
  await sharp(bytes,{raw:{width:600,height:600,channels:3}}).png().toFile(file);
  const {convertImage}=require('../infra/imageConverter');
  const opts={targetFormat:'webp',quality:90,minQuality:40,minWidth:150,outputDir:dir};
  const out=await convertImage(file,{...opts,targetKB:30});
  assert(fs.statSync(out).size<=30720);
  assert((await sharp(out).metadata()).width>=150);
  const missed=await convertImage(file,{...opts,targetKB:1,minWidth:600,minQuality:90});
  assert.match(missed.warning,/inviável/);
  assert.equal((await sharp(missed.file).metadata()).width,600);
});
test('meta de 25 MB reserva áudio e margem e conserva duração e sincronismo',async t=>{
  const root=scratch(t);
  const {videoBudget,transcodeVideo}=require('../core/videoConversionService');
  const {resolveFfmpegPath,resolveFfprobePath}=require('../infra/binaryPaths');
  const bytes=25*1048576;
  assert.equal(videoBudget(bytes,60,false).rate-videoBudget(bytes,60,true).rate,128);
  assert.throws(()=>videoBudget(bytes,7200,true),/inviável/);
  const file=path.join(root,'entrada.mp4');
  const exec=(exe,args)=>execFileSync(exe,args,{windowsHide:true,encoding:'utf8',timeout:90000});
  exec(resolveFfmpegPath(),['-v','error','-f','lavfi','-i','testsrc2=size=320x180:duration=3','-f','lavfi','-i','sine=duration=3','-c:v','libx264','-c:a','aac',file]);
  const out=await transcodeVideo(file,{outputDir:root,targetMB:25});
  assert(fs.statSync(out).size<=bytes);
  const streams=JSON.parse(exec(resolveFfprobePath(),['-v','error','-of','json','-show_streams',out])).streams;
  assert.equal(streams.length,2);
  assert(Math.abs(streams[0].duration-streams[1].duration)<.1);
  assert(Math.abs(streams[0].start_time-streams[1].start_time)<.1);
});
test('miniaturas, combinação, ordem, intervalo, PDF digital e digitalizado',async t=>{
  const dir=scratch(t);
  const {organize,compress,thumbnails}=require('../core/pdfTools');
  const paths=[];
  for(const [i,w] of [240,380].entries()){
    const pdf=await PDFDocument.create();
    const image=await pdf.embedJpg(await make(1800,1500).jpeg().toBuffer());
    for(let j=0;j<2;j++){
      const page=pdf.addPage([w+j,300]);
      page.drawImage(image,{x:0,y:0,width:200,height:200});
      if(i===0) page.drawText('Texto pesquisavel',{x:8,y:220,size:12});
    }
    const file=path.join(dir,'doc'+i+'.pdf');
    fs.writeFileSync(file,await pdf.save());
    paths.push(file);
  }
  const originals=paths.map(p=>fs.readFileSync(p));
  const thumbs=await thumbnails(paths);
  assert.equal(thumbs.length,4);
  const result=await organize(paths,{outputDir:dir,pageOrder:[3,0,2]});
  const pages=async file=>(await PDFDocument.load(fs.readFileSync(file))).getPages().map(p=>p.getWidth());
  assert.deepEqual(await pages(result),[381,240,380]);
  await assert.rejects(organize(paths,{outputDir:dir,pageOrder:[4]}),/Intervalo/);
  for(const [i,file] of paths.entries()){
    const out=await compress(file,{targetKB:1,outputDir:dir});
    assert.match(out.warning,/meta/);
    assert(fs.statSync(out.file).size<originals[i].length);
    assert.deepEqual(await pages(out.file),await pages(file));
    if(!i){
      const text=execFileSync(path.join(require('../infra/binaryPaths').BIN_ROOT,'gs','gswin64c.exe'),['-q','-dSAFER','-dBATCH','-dNOPAUSE','-sDEVICE=txtwrite','-sOutputFile=-','-f',out.file],{windowsHide:true,encoding:'utf8'});
      assert.match(text,/Texto pesquisavel/);
    }
    assert.deepEqual(fs.readFileSync(file),originals[i]);
  }
});

test('queda do processo isolado libera temporários e a próxima imagem termina',async t=>{
  const outputDir=scratch(t);
  const {QueueManager}=require('../core/queueManager');
  const queue=new QueueManager();
  const file=path.join(outputDir,'entrada.png');
  await make().png().toFile(file);
  const start=queue.pool.create.bind(queue.pool);
  let first=true;
  queue.pool.create=()=>{
    const slot=start();
    if(first){ first=false; setImmediate(()=>slot.child.kill()); }
    return slot;
  };
  const idle=once(queue,'idle');
  for(let i=0;i<2;i++) queue.addTask(createTask({kind:'image',inputPaths:[file],options:{outputDir}}));
  await idle;
  assert.deepEqual(queue.queue.map(j=>j.status),['failed','completed']);
  assert.match(queue.queue[0].errorMessage,/interrompido/);
  assert(!fs.readdirSync(outputDir).some(n=>n.startsWith('.uc-')));
});
test('limite, pausa, cancelamento, homônimos e barreira para tarefas agrupadas',async t=>{
  const outputDir=scratch(t);
  const queue=new (require('../core/queueManager').QueueManager)();
  queue.setParallel(2);
  const inputs=[];
  for(let i=0;i<4;i++){
    const dir=path.join(outputDir,String(i));
    fs.mkdirSync(dir);
    const file=path.join(dir,'igual.png');
    await make().png().toFile(file);
    inputs.push(file);
  }
  const tasks=inputs.map(p=>createTask({kind:'image',inputPaths:[p],options:{outputDir}}));
  tasks.push(createTask({kind:'image-pdf',inputPaths:inputs,options:{outputDir}}));
  let peak=0;
  queue.on('task-started',job=>{
    peak=Math.max(peak,queue.running.size);
    if(job.kind==='image-pdf') assert.equal(queue.running.size,1);
  });
  const stopped=once(queue,'task-cancelled');
  const complete=once(queue,'task-completed');
  tasks.forEach(task=>queue.addTask(task));
  queue.setPaused(true);
  assert(queue.cancel(tasks[0].id));
  await Promise.all([stopped,complete]);
  assert.equal(tasks[2].status,'pending');
  const idle=once(queue,'idle');
  queue.setPaused(false);
  await idle;
  assert.equal(peak,2);
  assert.deepEqual(tasks.map(t=>t.status),['cancelled','completed','completed','completed','completed']);
  assert.equal(new Set(tasks.slice(1,4).map(t=>t.resultPaths[0])).size,3);
  assert.equal((await PDFDocument.load(fs.readFileSync(tasks[4].resultPaths[0]))).getPageCount(),4);
});
test('recuperação distingue pendentes, interrompidas e publicadas, tolera última linha truncada e apaga dados',t=>{
  const root=scratch(t);
  const {Recovery}=require('../core/recovery');
  const jobs=[1,2,3].map(i=>createTask({kind:'image',inputPaths:[path.join(root,i+'.jpg')],options:optionsFor('image')}));
  const r=new Recovery(root);
  r.add(jobs);
  r.update({...jobs[0],status:'completed'});
  r.update({...jobs[1],status:'running'});
  fs.appendFileSync(r.file,'\n{');
  const restored=new Recovery(root);
  assert.deepEqual(restored.saved.map(t=>t.status),['running','pending']);
  restored.dismiss([jobs[1].id]);
  assert.deepEqual(new Recovery(root).saved.map(t=>t.id),[jobs[2].id]);
  restored.update({...jobs[2],status:'cancelled'});
  assert.equal(fs.existsSync(r.file),false);
});

test('Explorer filtra operações e favoritos, agrupa seleções e tem limpeza correspondente no NSIS',async t=>{
  const {actions,parse,keys,registry}=require('../infra/explorer');
  const id=require('node:crypto').randomUUID();
  const profile={kind:'image',name:'Personalizado "fotos"',pinned:true,id,options:{targetFormat:'webp',quality:85}};
  const profiles=[profile];
  const action='profile-'+id;
  assert(actions('jpg',profiles).some(a=>a.id===action));
  assert(!actions('mp4',profiles).some(a=>a.id===action));
  const files=['nome com espaço.jpg','maré.jpg'].map(f=>path.resolve(f));
  assert.deepEqual(parse(['app','--uc-open',action,...files,path.resolve('errado.mp4')],profiles),
    {kind:'image',options:profile.options,paths:files});
  assert.equal(parse(['app','--uc-open',action,...files],[]),undefined);
  const uninstall=fs.readFileSync(path.resolve(__dirname,'../build/installer.nsh'),'utf8');
  for(const key of keys) assert(uninstall.includes('DeleteRegKey HKCU "'+key+'"'));
  if(process.platform!=='win32') return;
  // Exercita o importador nativo em uma chave descartável fora das associações do usuário.
  const dir=scratch(t);
  const root='Software\\UC-Tests-'+id;
  const file=path.join(dir,'isolado.reg');
  const reg=(...args)=>execFileSync(path.join(process.env.SystemRoot,'System32','reg.exe'),args,{encoding:'utf8',windowsHide:true,stdio:'pipe'});
  const address='HKCU\\'+root;
  const apply=enabled=>{
    const body=registry(enabled,profiles,process.execPath).replaceAll('Software\\Classes\\SystemFileAssociations',root);
    assert(!body.includes('Software\\Classes'));
    fs.writeFileSync(file,body,'utf16le');
    reg('import',file);
  };
  try{
    apply(true);
    const key=address+'\\.jpg\\shell\\UniversalConverter';
    assert(reg('query',key+'\\shell\\UC-'+action+'\\command','/ve').includes('--uc-open '+action+' "%1"'));
    apply(false);
    assert.throws(()=>reg('query',key));
  }finally{
    reg('delete',address,'/f');
  }
});
