const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { setImmediate: nextTurn } = require('node:timers/promises');
const sharp = require('sharp');
const { createTask } = require('../core/taskTypes');

async function fixture(t) {
  const parent = path.resolve(os.tmpdir());
  const root = fs.mkdtempSync(path.join(parent, 'converter-queue-'));
  t.mock.method(os, 'homedir', () => root);
  t.after(() => {
    assert.equal(path.dirname(root), parent);
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  });
  const logger = require('../infra/logger');
  t.mock.method(logger, 'info', () => {});
  t.mock.method(logger, 'error', () => {});
  const { QueueManager } = require('../core/queueManager');
  const input = path.join(root, 'entrada.png');
  await sharp({ create: { width: 8, height: 8, channels: 3, background: 'blue' } }).png().toFile(input);
  const outputDir = path.join(root, 'destino');
  const task = kind => createTask({ kind, inputPaths: [input], options: { outputDir } });
  return { queue: new QueueManager(), task, outputDir };
}

test('pausa antes de adicionar, termina a tarefa iniciada e retoma as pendentes na ordem', async t => {
  const { queue, task } = await fixture(t);
  const jobs = [task('spritesheet'), task('image'), task('image')];
  const started = [];
  const completed = [];
  let idleCount = 0;
  queue.on('idle', () => idleCount++);
  queue.on('task-started', job => started.push(job.id));
  queue.on('task-completed', job => completed.push({ ...job }));
  assert.equal(queue.isPaused, false);
  assert.equal(queue.setPaused(true), true);
  for (const job of jobs) queue.addTask(job);
  await nextTurn();
  assert.deepEqual(started, []);
  assert.equal(idleCount, 0);

  const first = once(queue, 'task-completed');
  assert.equal(queue.setPaused(false), false);
  assert.equal(jobs[0].status, 'running');
  assert.equal(queue.setPaused(true), true);
  await first;
  // Permite que o finally da tarefa agende e tente a próxima conversão.
  await nextTurn();
  await nextTurn();
  assert.deepEqual(jobs.map(job => job.status), ['completed', 'pending', 'pending']);
  assert.equal(queue.isProcessing, false);
  assert.equal(idleCount, 0);
  assert.equal(completed[0].resultPaths.length, 2);
  const bytes = completed[0].resultPaths.reduce((sum, file) => sum + fs.statSync(file).size, 0);
  assert.equal(completed[0].outputBytes, bytes);
  assert.ok(Number.isInteger(completed[0].elapsedMs) && completed[0].elapsedMs >= 0);
  assert.equal(jobs[1].elapsedMs, null);

  jobs[2].status = 'cancelled';
  const done = once(queue, 'idle');
  queue.setPaused(false);
  queue.setPaused(false);
  await done;
  assert.deepEqual(started, [jobs[0].id, jobs[1].id]);
  assert.deepEqual(jobs.map(job => job.status), ['completed', 'completed', 'cancelled']);
  assert.equal(idleCount, 1);
});

test('falha tem duração e erro na medição de tamanho preserva o sucesso da conversão', async t => {
  const { queue, task, outputDir } = await fixture(t);
  const original = fs.promises.stat;
  const output = path.join(outputDir, 'entrada.webp');
  let measured = false;
  t.mock.method(fs.promises, 'stat', async file => {
    if (file !== output) return original(file);
    measured = true;
    throw new Error('Medição indisponível');
  });
  const failed = once(queue, 'task-failed');
  const completed = once(queue, 'task-completed');
  const idle = once(queue, 'idle');
  queue.addTask(task('inexistente'));
  queue.addTask(task('image'));
  const [bad] = await failed;
  assert.equal(bad.status, 'failed');
  assert.ok(Number.isInteger(bad.elapsedMs) && bad.elapsedMs >= 0);
  assert.equal(bad.outputBytes, null);
  const [good] = await completed;
  assert.equal(measured, true);
  assert.equal(good.outputBytes, null);
  assert.equal(good.status, 'completed');
  assert.deepEqual(good.resultPaths, [output]);
  assert.ok(fs.statSync(output).size > 0);
  await idle;
});
