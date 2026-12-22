// core/videoSpritesheetService.js
const fs = require('fs');
const path = require('path');
const {
  withExtractedFrames,
  getVideoFps,
} = require('../infra/videoConverter');
const { buildSpritesheetFromImages } = require('./spriteService');
const { getOutputDirForKind } = require('../infra/outputService');

/**
 * Vídeo -> Spritesheet (PNG + JSON).
 * Meta JSON ganha: frameWidth, frameHeight, frameCount, columns, rows, videoFps.
 * Saída vai sempre para:
 *   Downloads/Mídias convertidas/Spritesheets criados
 * (a não ser que options.outputDir seja sobrescrito).
 */
async function videoToSpritesheet(inputPath, options = {}) {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Arquivo de entrada não encontrado: ${inputPath}`);
  }

  const ext = path.extname(inputPath).toLowerCase();
  const allowedInputs = ['.mp4', '.mkv', '.avi', '.mov', '.webm'];

  if (!allowedInputs.includes(ext)) {
    throw new Error(
      `Formato de entrada não suportado para vídeo→spritesheet: ${ext}. ` +
        `Use um destes: ${allowedInputs.join(', ')}`
    );
  }

  const outputDir = options.outputDir || getOutputDirForKind('video-spritesheet');
  const outputName = options.outputName || path.parse(inputPath).name + '_sheet';
  const width = Number.isFinite(options.width) && options.width > 0
    ? Math.max(32, Math.round(options.width))
    : undefined;

  return withExtractedFrames(inputPath, { ...options, width, outputDir }, async (frames) => {
    return buildSpritesheetFromImages(frames, {
      columns: options.columns,
      outputName,
      outputDir,
      videoFps: (await getVideoFps(inputPath).catch(() => null)) || 12,
    });
  });
}

module.exports = { videoToSpritesheet };
