// core/queueManager.js
// Gerencia fila de conversões, executando uma tarefa por vez.

const EventEmitter = require('events');
const fs = require('node:fs');
const path = require('path');
const logger = require('../infra/logger');

const { runWithStagedOutputs, validateOutputName } = require('../infra/outputService');

const { modes, accepts, grouped, optionsFor } = require('../ui/catalog');
const runner = require('../infra/processRunner');

function outputFiles(result) {
  if (Array.isArray(result)) return result;
  if (typeof result === 'string') return [result];
  if (result?.videoPath) return [result.videoPath];
  if (result?.sheetPath && result?.metaPath) return [result.sheetPath, result.metaPath];
  throw new Error('O conversor não retornou os arquivos esperados.');
}

async function measureOutputs(files) {
  let total = 0;
  try {
    // Limita a uma consulta por vez, inclusive para PDFs com muitas páginas.
    for (const file of files) total += (await fs.promises.stat(file)).size;
    return total;
  } catch {
    // A publicação já terminou. O usuário pode ter movido uma das saídas.
    return null;
  }
}

async function convertTask({ kind, inputPaths, options = {} }, pool) {
  const load = Object.hasOwn(modes, kind) && modes[kind].load;
  if (!load) throw new Error(`Tipo de tarefa não suportado: ${kind}`);
  if (!inputPaths?.length) throw new Error('Selecione ao menos um arquivo.');
  if (!inputPaths.every(file => accepts(kind,file))) throw new Error('Entrada incompatível.');
  options = { ...optionsFor(kind, options), outputDir:options.outputDir, plannedName:options.plannedName,
    conflict:options.conflict, pageOrder:options.pageOrder, flowName:options.flowName };
  const convert = modes[kind].isolated
    ? (input,options) => pool.run({kind,input,options},runner.current().signal) : load();

  // Cada saída independente tem sua própria pasta, mesmo se uma integração
  // enviar dois caminhos com o mesmo nome na mesma tarefa.
  const inputs = grouped(kind) ? [inputPaths] : inputPaths;
  const results = [];
  for (const input of inputs) {
    // Em conversões por página, o nome base também vira uma pasta.
    if (modes[kind].paged) {
      validateOutputName(path.parse(input).name);
    }
    const published = await runWithStagedOutputs(kind, options, async stagedOptions => {
      runner.checkpoint();
      const result = await convert(input, stagedOptions);
      if (result?.warning) runner.current().task.warning=result.warning;
      const outputs = outputFiles(result?.file || result);
      // O cancelamento deixa de ser aceito quando a publicação começa.
      runner.checkpoint();
      runner.current().publishing = true;
      runner.report('Salvando arquivos');
      return outputs;
    });
    results.push(...published);
  }
  return results;
}

class QueueManager extends EventEmitter {
  constructor() {
    super();
    this.queue = [];
    this.isPaused = false;
    this.running = new Map();
    this.pool = new (require('./workerPool').WorkerPool)();
    this.parallel = 1;
  }

  get isProcessing() { return this.running.size > 0; }

  setParallel(n) {
    if (![1,2,3,4].includes(n)) throw Error('Escolha de 1 a 4 imagens simultâneas.');
    this.parallel = n;
    if (this.queue.some(t=>t.status==='pending')) this._processNext();
    return n;
  }

  cancel(id) {
    const task = this.queue.find(t => t.id === id);
    if (task?.status === 'pending') {
      task.status = 'cancelled';
      this.emit('task-cancelled', task);
      return true;
    }
    const job = this.running.get(id);
    if (!job || job.task !== task || job.publishing || task.cancelling || task.status !== 'running') return false;
    task.cancelling = true;
    task.progress = { stage:'Cancelando ao encerrar a etapa atual…' };
    job.controller.abort();
    this.emit('task-progress', task);
    return true;
  }

  setPaused(paused) {
    const resume = this.isPaused && !paused;
    this.isPaused = Boolean(paused);
    if (resume && this.queue.some((task) => task.status === 'pending')) {
      this._processNext();
    }
    return this.isPaused;
  }

  addTask(task) {
    this.queue.push(task);
    logger.info(`[QueueManager] Adicionada id=${task.id} kind=${task.kind} entradas=${task.inputPaths.length}`);
    this.emit('task-added', task);
    if (!this.isPaused) this._processNext();
  }

  _processNext() {
    const next = this.queue.find(t=>t.status==='pending');
    if (!next) {
      if (!this.isProcessing && !this.idle) {
        this.idle=true;
        this.pool.close();
        this.emit('idle');
      }
      return;
    }
    this.idle=false;
    if(this.isPaused || this.running.size>=this.parallel) return;
    // Operações agrupadas e motores externos funcionam como barreiras na fila.
    if(this.isProcessing && (next.kind!=='image' || [...this.running.values()].some(r=>r.task.kind!=='image'))) return;
    this._runTask(next)
      .catch(err=>logger.error('Falha na fila: '+err.message))
      .finally(()=>setImmediate(()=>this._processNext()));
    if (next.kind==='image' && this.parallel>this.running.size) this._processNext();
  }

  async _runTask(task) {
    const started = performance.now();
    const controller = new AbortController();
    const context = {
      task, controller, signal:controller.signal,
      progress: progress => {
        task.progress = progress;
        task.publishing = Boolean(context.publishing);
        this.emit('task-progress', task);
      },
    };
    this.running.set(task.id,context);
    task.status = 'running';
    task.progress = { stage:'Preparando arquivos' };
    logger.info(`[QueueManager] Iniciada id=${task.id} kind=${task.kind}`);
    this.emit('task-started', task);

    try {
      task.inputBytes = await measureOutputs(task.inputPaths);
      task.resultPaths = await runner.withTask(context, () => convertTask(task,this.pool));
      task.outputBytes = await measureOutputs(task.resultPaths);
      task.elapsedMs = Math.round(performance.now() - started);
      task.status = 'completed';
      task.progress = { stage:'Concluída', percent:100 };

      logger.info(`[QueueManager] Concluída id=${task.id} kind=${task.kind} saídas=${task.resultPaths.length}`);

      this.emit('task-completed', task);
    } catch (err) {
      task.elapsedMs = Math.round(performance.now() - started);
      if (controller.signal.aborted) {
        task.status = 'cancelled';
        task.cancelling = false;
        task.progress = null;
        this.emit('task-cancelled', task);
        return;
      }
      task.status = 'failed';
      const message=err.message || String(err);
      task.errorMessage=task.options.flowName && !message.startsWith('Etapa ')
        ? 'Etapa 3 · Nome e destino · '+message : message;

      // O erro exibido na janela pode conter nomes e caminhos pessoais.
      logger.error(`[QueueManager] Falha id=${task.id} kind=${task.kind} código=${err.code || err.name}`);

      this.emit('task-failed', task, err);
    } finally {
      this.running.delete(task.id);
      if(!this.running.size && this.isPaused) this.pool.close();
    }
  }
}

module.exports = {
  QueueManager,
  supportedKinds: Object.keys(modes),
};
