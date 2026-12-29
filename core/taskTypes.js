// core/taskTypes.js

/**
 * Tipos de conversão suportados pela engine / QueueManager.
 *
 * - image              → imagem -> imagem (PNG/JPG/WebP etc.)
 * - image-svg          → imagem -> bitmap incorporado em SVG
 * - audio-convert      → áudio -> áudio
 * - video-convert      → vídeo -> vídeo
 * - video-mp3          → vídeo -> áudio (MP3)
 * - video-gif          → vídeo -> GIF
 * - spritesheet        → múltiplas imagens -> spritesheet (PNG + JSON)
 * - video-spritesheet  → vídeo -> spritesheet (PNG + JSON)
 * - spritesheet-video  → spritesheet (PNG + JSON) -> vídeo
 * - image-pdf          → uma ou várias imagens -> PDF
 * - pdf-image          → PDF -> uma imagem por página
 * - docx-pdf           → DOCX -> PDF
 * - pdf-docx           → PDF -> DOCX
 * - pptx-pdf           → PPTX -> PDF
 * - pptx-image         → PPTX -> imagens (via PDF intermediário)
 * - xlsx-pdf           → XLSX -> PDF
 * - xlsx-image         → XLSX -> imagens (via PDF intermediário)
 *
 * OBS:
 * - Para 'spritesheet' e 'image-pdf', normalmente usamos vários inputPaths.
 * - Para os demais kinds, em geral é 1 inputPath por task.
 *
 * @typedef {'image'
 *         | 'image-svg'
 *         | 'audio-convert'
 *         | 'video-convert'
 *         | 'video-mp3'
 *         | 'video-gif'
 *         | 'spritesheet'
 *         | 'video-spritesheet'
 *         | 'spritesheet-video'
 *         | 'image-pdf'
 *         | 'docx-pdf'
 *         | 'pdf-image'
 *         | 'pdf-docx'
 *         | 'pptx-pdf'
 *         | 'pptx-image'
 *         | 'xlsx-pdf'
 *         | 'xlsx-image'
 * } ConversionKind
 */

/**
 * @typedef {'pending' | 'running' | 'completed' | 'failed' | 'cancelled'} ConversionStatus
 */

/**
 * Estrutura base de uma tarefa de conversão.
 *
 * @typedef {Object} ConversionTask
 * @property {string} id                   - ID único da tarefa
 * @property {ConversionKind} kind         - Tipo de conversão
 * @property {string[]} inputPaths         - Arquivos de entrada
 * @property {object} options              - Opções específicas da conversão
 * @property {ConversionStatus} status     - Estado atual
 * @property {string[] | null} resultPaths - Arquivos de saída gerados
 * @property {string | null} errorMessage  - Mensagem de erro, se falhou
 * @property {number | null} elapsedMs     - Duração da execução, sem a espera na fila
 * @property {number | null} outputBytes   - Soma dos tamanhos das saídas, se disponível
 */

/**
 * Cria uma tarefa de conversão padronizada.
 *
 * @param {{ kind: ConversionKind, inputPaths: string[], options?: object }} params
 * @returns {ConversionTask}
 */
function createTask(params) {
  const { kind, inputPaths, options } = params || {};

  if (!kind) {
    throw new Error('ConversionTask precisa de um "kind" válido.');
  }

  if (!Array.isArray(inputPaths) || inputPaths.length === 0) {
    throw new Error('ConversionTask precisa de pelo menos um inputPath.');
  }

  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    batchId: params.batchId || require('node:crypto').randomUUID(),
    inputBytes: null, progress: null,
    kind,
    inputPaths,
    options: options || {},
    status: 'pending',
    resultPaths: null,
    errorMessage: null,
    elapsedMs: null,
    outputBytes: null,
  };
}

module.exports = {
  createTask,
};
