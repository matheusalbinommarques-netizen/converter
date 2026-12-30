const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {once}=require('node:events');
const sharp=require('sharp');
const {FolderMonitor}=require('../core/folderMonitor');
test('fluxo salvo e recarregado redimensiona, converte, renomeia e registra a etapa que falhou',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uc-flow-'));
  t.mock.method(os,'homedir',()=>dir);
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  const {changeFlow,flows}=require('../core/workflows');
  const {plan}=require('../core/batchPlan');
  const {QueueManager}=require('../core/queueManager');
  const {createTask}=require('../core/taskTypes');
  const outputDir=path.join(dir,'saidas');
  const files=['um','quebrado','dois'].map(s=>path.join(dir,s+'.jpg'));
  const jpeg=await sharp({create:{width:128,height:72,channels:3,background:'red'}}).jpeg().toBuffer();
  files.forEach((file,i)=>fs.writeFileSync(file,i===1?'erro':jpeg));
  changeFlow({action:'save',name:'Site',options:{width:64,targetFormat:'webp'},rename:{prefix:'site-',sequence:true}});
  const [flow]=flows();
  assert(!JSON.stringify(flow).includes(dir));
  const jobs=await plan('image',files,flow.options,flow.rename,outputDir);
  const q=new QueueManager();
  const idle=once(q,'idle');
  for(const {inputPaths,plannedName} of jobs)
    q.addTask(createTask({kind:'image',inputPaths,options:{...flow.options,outputDir,plannedName,flowName:flow.name}}));
  await idle;
  assert.deepEqual(q.queue.map(j=>j.status),['completed','failed','completed']);
  assert.match(q.queue[1].errorMessage,/Etapa 1/);
  assert.deepEqual(fs.readdirSync(outputDir).sort(),['site-dois-003.webp','site-um-001.webp']);
  for(const f of fs.readdirSync(outputDir)){
    const m=await sharp(fs.readFileSync(path.join(outputDir,f))).metadata();
    assert.deepEqual([m.width,m.height,m.format],[64,36,'webp']);
  }
  assert.deepEqual(fs.readFileSync(files[0]),jpeg);
  assert.equal(fs.readFileSync(files[1],'utf8'),'erro');
  assert.equal(changeFlow({action:'delete',id:flow.id}).length,0);
});
test('monitor aguarda estabilidade e liberação, ignora arquivos antigos, evita ciclos e respeita pausa',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'uc-monitor-'));
  const input=path.join(root,'entrada'),out=path.join(root,'saída');
  fs.mkdirSync(input);fs.mkdirSync(out);
  const seen=[];
  const monitor=new FolderMonitor(async files=>seen.push(...files),{stableMs:500});
  t.after(()=>{monitor.stop();fs.rmSync(root,{recursive:true,force:true,maxRetries:4});});
  fs.writeFileSync(path.join(input,'antigo.png'),'antigo');
  await assert.rejects(monitor.start(input,input,{},false),/ciclos/);
  await assert.rejects(monitor.start(input,root,{},false),/ciclos/);
  await monitor.start(input,out,{name:'Teste'},false);
  const file=path.join(input,'teste.png');
  const stream=fs.openSync(file,'w');
  try{
    fs.writeSync(stream,'primeiro bloco');
    await monitor.tick(0);
    fs.writeSync(stream,'segundo bloco');
    await monitor.tick(450);
    await monitor.tick(600);
    assert.equal(seen.length,0);
    if(process.platform==='win32'){
      await monitor.tick(1100);
      assert.equal(seen.length,0);
    }
  }finally{fs.closeSync(stream);}
  monitor.current.paused=true;
  await monitor.tick(2000);
  assert.equal(seen.length,0);
  monitor.current.paused=false;
  await monitor.tick(3000);
  await monitor.tick(4000);
  // O TEMP do runner Windows pode usar o nome curto 8.3. O monitor resolve a pasta real.
  assert.deepEqual(seen,[await fs.promises.realpath(file)]);
  fs.writeFileSync(path.join(out,'resultado.png'),'saída');
  await monitor.tick(5000);
  assert.equal(seen.length,1);
  monitor.stop();
  await monitor.tick(6000);
  assert.equal(seen.length,1);
});
