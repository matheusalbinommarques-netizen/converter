// core/queueManager.js
// Gerencia fila de conversões, executando uma tarefa por vez.

const EventEmitter = require('events');
const fs = require('node:fs');
const path = require('path');
const logger = require('../infra/logger');

const { runWithStagedOutputs, validateOutputName } = require('../infra/outputService');

// Só a primeira tarefa de cada tipo paga o custo de carregar seu motor.
// O cache de módulos do Node reutiliza a implementação nas tarefas seguintes.
const converters = new Map([
  ['image', () => require('./conversionService').convertImageWithOptions],
  ['image-svg', () => require('./imageVectorService').rasterToSvg],
  ['audio-convert', () => require('./videoConversionService').convertAudioFormat],
  ['video-mp3', () => require('./videoConversionService').extractAudioAsMp3],
  ['video-convert', () => require('./videoConversionService').transcodeVideo],
  ['video-gif', () => require('./gifConversionService').videoToGif],
  ['spritesheet', () => require('./spriteService').buildSpritesheetFromImages],
  ['video-spritesheet', () => require('./videoSpritesheetService').videoToSpritesheet],
  ['spritesheet-video', () => require('./spritesheetToVideoService').spritesheetToVideo],
  ['docx-pdf', () => require('./docConversionService').docxToPdf],
  ['pdf-docx', () => require('./docConversionService').pdfToDocx],
  ['pptx-pdf', () => require('./docConversionService').pptxToPdf],
  ['pptx-image', () => require('./docConversionService').pptxToImages],
  ['xlsx-pdf', () => require('./docConversionService').xlsxToPdf],
  ['xlsx-image', () => require('./docConversionService').xlsxToImages],
  ['image-pdf', () => require('./pdfConversionService').imagesToPdf],
  ['pdf-image', () => require('./pdfConversionService').pdfToImages],
]);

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

async function convertTask({ kind, inputPaths, options = {} }) {
  const load = converters.get(kind);
  if (!load) throw new Error(`Tipo de tarefa não suportado: ${kind}`);
  if (!inputPaths?.length) throw new Error('Selecione ao menos um arquivo.');
  const convert = load();

  // Cada saída independente tem sua própria pasta, mesmo se uma integração
  // enviar dois caminhos com o mesmo nome na mesma tarefa.
  const grouped = kind === 'spritesheet' || kind === 'image-pdf';
  const inputs = grouped ? [inputPaths] : inputPaths;
  const results = [];
  for (const input of inputs) {
    // Em conversões por página, o nome base também vira uma pasta.
    if (['pdf-image', 'xlsx-image', 'pptx-image'].includes(kind)) {
      validateOutputName(path.parse(input).name);
    }
    const published = await runWithStagedOutputs(kind, options, async (stagedOptions) =>
      outputFiles(await convert(input, stagedOptions))
    );
    results.push(...published);
  }
  return results;
}

class QueueManager extends EventEmitter {
  constructor() {
    super();
    this.queue = [];
    this.isProcessing = false;
    this.isPaused = false;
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
    if (this.isProcessing) return;

    const next = this.queue.find((t) => t.status === 'pending');
    if (!next) {
      logger.info('[QueueManager] Fila vazia, entrando em idle.');
      this.emit('idle');
      return;
    }

    // Uma fila pausada pode ter trabalho pendente. A tarefa atual termina
    // normalmente e as demais aguardam a retomada.
    if (this.isPaused) return;

    this.isProcessing = true;
    this._runTask(next)
      .catch((err) => {
        console.error('[QueueManager] Erro inesperado ao rodar tarefa:', err);
        logger.error(`[QueueManager] Erro inesperado id=${next.id} kind=${next.kind}`);
      })
      .finally(() => {
        this.isProcessing = false;
        setImmediate(() => this._processNext());
      });
  }

  async _runTask(task) {
    const started = performance.now();
    task.status = 'running';
    logger.info(`[QueueManager] Iniciada id=${task.id} kind=${task.kind}`);
    this.emit('task-started', task);

    try {
      task.resultPaths = await convertTask(task);
      task.outputBytes = await measureOutputs(task.resultPaths);
      task.elapsedMs = Math.round(performance.now() - started);
      task.status = 'completed';

      logger.info(`[QueueManager] Concluída id=${task.id} kind=${task.kind} saídas=${task.resultPaths.length}`);

      this.emit('task-completed', task);
    } catch (err) {
      task.elapsedMs = Math.round(performance.now() - started);
      task.status = 'failed';
      task.errorMessage = err.message || String(err);

      // O erro exibido na janela pode conter nomes e caminhos pessoais.
      logger.error(`[QueueManager] Falha id=${task.id} kind=${task.kind} código=${err.code || err.name}`);

      this.emit('task-failed', task, err);
    }
  }
}

module.exports = {
  QueueManager,
  supportedKinds: [...converters.keys()],
};
