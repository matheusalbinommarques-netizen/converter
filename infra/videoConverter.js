// infra/videoConverter.js
// Conversões de vídeo (→ áudio, → GIF, extração de frames) usando ffmpeg.
// Integrado com outputService para salvar em:
//   Downloads/Mídias convertidas/...

const fs = require('fs');
const path = require('path');
const { runFfmpeg, probe } = require('./processRunner');
const { getOutputDirForKind, withTemporaryDirectory, runWithStagedOutputs } = require('./outputService');


/**
 * Garante que o input existe.
 */
function assertInputExists(inputPath) {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Arquivo de entrada não encontrado: ${inputPath}`);
  }
}

/**
 * Garante que o vídeo tem pelo menos uma trilha de áudio.
 * Se não tiver, lança um erro amigável.
 */
async function ensureHasAudioStream(inputPath) {
  const meta = await probe(inputPath);
  const hasAudio =
    meta &&
    Array.isArray(meta.streams) &&
    meta.streams.some((s) => s.codec_type === 'audio');

  if (!hasAudio) {
    throw new Error('Este vídeo não possui nenhuma trilha de áudio para extrair.');
  }
}

// A API legada também precisa preservar os resultados anteriores.
async function convertVideoToMp3(inputPath, outputDir) {
  assertInputExists(inputPath);
  await ensureHasAudioStream(inputPath);

  const [published] = await runWithStagedOutputs('video-mp3', { outputDir }, async (staged) => {
    const file = path.join(staged.outputDir, path.parse(inputPath).name + '.mp3');
    await runFfmpeg(['-y','-i',inputPath,'-vn','-c:a','libmp3lame','-b:a','192k',file]);
    return [file];
  });
  return published;
}

/**
 * Vídeo -> GIF
 * options:
 *   - width: px (opcional)
 *   - fps: frames/s (opcional)
 *   - outputDir: opcional
 *
 * Se outputDir não for passado, usa:
 *   Downloads/Mídias convertidas/Gifs criados
 */
async function convertVideoToGif(inputPath, options = {}) {
  assertInputExists(inputPath);

  const { width, fps, outputDir } = options;

  const finalOutputDir = outputDir || getOutputDirForKind('video-gif');

  if (!fs.existsSync(finalOutputDir)) {
    fs.mkdirSync(finalOutputDir, { recursive: true });
  }

  const parsed = path.parse(inputPath);
  const outPath = path.join(finalOutputDir, `${parsed.name}.gif`);

  const filters = [];

  if (width && Number.isFinite(width)) {
    const w = Math.max(16, Math.round(width));
    filters.push(`scale=${w}:-1:flags=lanczos`);
  }

  if (fps && Number.isFinite(fps)) {
    const f = Math.max(1, Math.round(fps));
    filters.push(`fps=${f}`);
  }

  const segment=await require('./clips').clip(inputPath,options);
  await runFfmpeg(['-y','-i',inputPath,...segment.args,...(filters.length ? ['-vf',filters.join(',')] : []),'-loop','0',outPath],{duration:segment.duration});
  return outPath;
}

/**
 * O limite incide no próprio FFmpeg, antes de gravar os PNGs. Cada execução
 * recebe seu diretório e só ele é removido depois que o consumidor terminar.
 */
async function withExtractedFrames(inputPath, options, useFrames) {
  assertInputExists(inputPath);
  const { width, outputDir, frameCount } = options;
  if (frameCount != null && (!Number.isSafeInteger(frameCount) || frameCount < 1)) {
    throw new Error('Informe uma quantidade inteira e positiva de quadros.');
  }

  const root = outputDir || getOutputDirForKind('video-spritesheet');
  return withTemporaryDirectory(root, async (framesDir) => {
    const pattern = path.join(framesDir, 'frame-%06d.png');
    const args = ['-i',inputPath];
    if (Number.isFinite(width) && width > 0) args.push('-vf','scale='+Math.max(16,Math.round(width))+':-1:flags=lanczos');
    if (frameCount != null) args.push('-frames:v',String(frameCount));
    await runFfmpeg([...args,pattern], {duration:null,stage:'Extraindo quadros'});
    const files = (await fs.promises.readdir(framesDir))
      .filter((name) => /^frame-\d+\.png$/.test(name))
      .sort()
      .map((name) => path.join(framesDir, name));
    if (!files.length) throw new Error('Nenhum quadro foi gerado a partir do vídeo.');
    return useFrames(files);
  }, options.cleanupFrames === false);
}

// A API de extração avulsa entrega os próprios PNGs ao chamador.
async function extractAllFramesToPngs(inputPath, options = {}) {
  return withExtractedFrames(inputPath, { ...options, cleanupFrames: false }, (files) => files);
}

/**
 * Obtém FPS aproximado do vídeo usando ffprobe.
 */
async function getVideoFps(inputPath) {
  assertInputExists(inputPath);

  const meta = await probe(inputPath);
  return extractFpsFromMeta(meta);
}

/**
 * Extrai FPS de metadados do ffprobe.
 */
function extractFpsFromMeta(meta) {
  if (!meta || !meta.streams) return null;
  const videoStream = meta.streams.find((s) => s.codec_type === 'video');
  if (!videoStream) return null;

  // Tenta r_frame_rate ou avg_frame_rate (formato "30000/1001", etc.)
  const rateStr = videoStream.r_frame_rate || videoStream.avg_frame_rate;
  if (!rateStr || rateStr === '0/0') return null;

  const [numStr, denStr] = rateStr.split('/');
  const num = Number(numStr);
  const den = Number(denStr || 1);
  if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) {
    return null;
  }

  const fps = num / den;
  return fps && fps > 0 ? fps : null;
}

module.exports = {
  convertVideoToMp3,
  convertVideoToGif,
  extractAllFramesToPngs,
  withExtractedFrames,
  getVideoFps,
};
