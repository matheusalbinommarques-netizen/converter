const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { execFileSync } = require('node:child_process');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { runProcess } = require('../infra/processRunner');
const { resolveFfmpegPath } = require('../infra/binaryPaths');

test('o executor limita espera, propaga erros e permite uma nova execução', async () => {
  await assert.rejects(runProcess(process.execPath, ['-e','setInterval(()=>{},1000)'],{timeoutMs:150}), {code:'ETIMEDOUT'});
  await assert.rejects(runProcess(process.execPath, ['-e','console.error("teste");process.exit(3)']), /teste/);
  await assert.rejects(runProcess(path.join(os.tmpdir(),'uc-ausente.exe'), []),{code:'ENOENT'});
  assert.equal((await runProcess(process.execPath,['-e','console.log(123)'])).trim(),'123');
});

test('cancela FFmpeg com progresso real, preserva saída antiga e respeita pausa', {timeout:120000}, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'uc-cancel-'));
  t.mock.method(os,'homedir',()=>root);
  t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:3}));
  const logger = require('../infra/logger');
  t.mock.method(logger,'info',()=>{});
  const { QueueManager } = require('../core/queueManager');
  const { createTask } = require('../core/taskTypes');
  const file = path.join(root,'longo.mp4');
  const old = path.join(root,'longo_mp4.mp4');
  fs.writeFileSync(old,'anterior');
  execFileSync(resolveFfmpegPath(),['-v','error','-f','lavfi','-i','testsrc2=s=128x72:r=30:d=90',
    '-c:v','libx264','-preset','ultrafast',file],{windowsHide:true});
  const queue = new QueueManager();
  const task = createTask({kind:'video-convert',inputPaths:[file],options:{outputDir:root,width:960}});
  const next = createTask({kind:'video-convert',inputPaths:[file],options:{outputDir:root,width:64}});
  const events = [];
  for (const status of ['completed','failed','cancelled']) queue.on('task-'+status, job=>events.push([job.id,status]));
  const progress = [];
  queue.on('task-progress', job=>{
    if (job.progress.percent == null || job.id !== task.id) return;
    progress.push(job.progress);
    if (job.progress.etaMs != null) {
      queue.setPaused(true);
      queue.cancel(task.id);
    }
  });
  const cancelled = once(queue,'task-cancelled');
  queue.addTask(task);
  queue.addTask(next);
  await Promise.race([cancelled,once(queue,'idle').then(()=>{throw Error('Cancelamento não ocorreu');})]);
  assert.ok(progress.some(p => p.percent > 0 && p.percent < 100 && p.etaMs > 0));
  assert.equal(next.status,'pending');
  assert.equal(queue.cancel(task.id),false);
  assert.equal(fs.readFileSync(old,'utf8'),'anterior');
  assert.deepEqual(fs.readdirSync(root).filter(n=>n.startsWith('.uc-')),[]);
  const idle = once(queue,'idle');
  queue.setPaused(false);
  await idle;
  assert.deepEqual(events,[[task.id,'cancelled'],[next.id,'completed']]);
  assert.equal(next.progress.percent,100);
  assert.ok(next.outputBytes > 0 && next.inputBytes > 0);
});
