// core/spritesheetToVideoService.js
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const runner = require('../infra/processRunner');
const { resolveOutputDir, withTemporaryDirectory } = require('../infra/outputService');


const { resolveGrid } = require('./sheetGrid');

async function inspectSheet(sheetPath, preview = false) {
  const { dir, name, ext } = path.parse(sheetPath);
  if (!['.png', '.webp'].includes(ext.toLowerCase()))
    throw new Error('Selecione uma spritesheet em PNG ou WebP.');
  const image = sharp(sheetPath);
  const { width, height, pages } = await image.metadata();
  const info = { width, height, pages, metadata: null };
  const json = path.join(dir, name + '.json');
  try {
    const stat = await fs.promises.stat(json);
    if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw new Error('JSON inválido.');
    const meta = JSON.parse(await fs.promises.readFile(json, 'utf8'));
    const metadata = {
      frameWidth: meta.frameWidth ?? meta.meta?.frameWidth ?? meta.frames?.[0]?.w,
      frameHeight: meta.frameHeight ?? meta.meta?.frameHeight ?? meta.frames?.[0]?.h,
      frameCount: meta.frameCount ?? meta.meta?.frameCount ?? meta.frames?.length,
      videoFps: meta.videoFps ?? meta.meta?.videoFps ?? 12,
    };
    const valid = resolveGrid({ width, height, metadata });
    if ((meta.columns != null && meta.columns !== valid.columns) ||
        (meta.rows != null && meta.rows !== valid.rows)) throw new Error('Grade inválida.');
    info.metadata = metadata;
  } catch { /* Sem uma grade confiável, exigir os parâmetros manuais. */ }
  if (preview) {
    const png = await image.resize(900, 580, { fit:'inside', withoutEnlargement:true }).png().toBuffer();
    info.url = 'data:image/png;base64,' + png.toString('base64');
  }
  return info;
}

async function spritesheetToVideo(sheetPath, options = {}) {
  const parsed = path.parse(sheetPath);
  const ext = parsed.ext.toLowerCase();
  const info = await inspectSheet(sheetPath);
  const { pages } = info;
  const { frameWidth, frameHeight, frameCount, fps, columns, rows } = resolveGrid(info, options);
  const outputDir = resolveOutputDir('spritesheet-video', options.outputDir);
  const videoPath = path.join(outputDir, parsed.name + '_rebuild.mp4');

  // untile decodifica a folha uma vez e entrega os quadros diretamente ao
  // codificador, inclusive quando a última linha tem células vazias.
  if (options.cleanupFrames !== false && !(pages > 1)) {
    const filters = [];
    // O WebP pode usar crominância subamostrada, que exige recortes pares.
    if (ext === '.webp' && (frameWidth % 2 || frameHeight % 2)) filters.push('format=rgb24');
    filters.push(`untile=${columns}x${rows}`, 'settb=AVTB', `setpts=N/(${fps}*TB)`,
      'pad=ceil(iw/2)*2:ceil(ih/2)*2');
    try {
      await runner.runFfmpeg([
        '-threads', '1', '-filter_threads', '1',
        '-i', sheetPath, '-vf', filters.join(','), '-frames:v', String(frameCount),
        '-r', String(fps), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-y', videoPath,
      ], { duration: frameCount / fps });
      return { videoPath };
    } catch (err) {
      // Algumas versões externas do FFmpeg não incluem o filtro untile.
      if (!/No such filter.*untile/i.test(err.stderr || '')) {
        throw new Error('Erro ao reconstruir o vídeo. ' + (err.stderr || err.message));
      }
    }
  }

  return withTemporaryDirectory(outputDir, async (framesDir) => {
    // Limitar as decodificações simultâneas e aguardar todas as escritas em
    // andamento antes de remover a pasta, inclusive se uma delas falhar.
    const batchSize = 4;
    for (let start = 0; start < frameCount; start += batchSize) {
      runner.checkpoint();
      const count = Math.min(batchSize, frameCount - start);
      const batch = Array.from({ length: count }, async (_, offset) => {
        const index = start + offset;
        const left = (index % columns) * frameWidth;
        const top = Math.floor(index / columns) * frameHeight;
        const filename = 'frame-' + String(index).padStart(6, '0') + '.png';
        return sharp(sheetPath)
          .extract({ left, top, width: frameWidth, height: frameHeight })
          .toFile(path.join(framesDir, filename));
      });
      const failed = (await Promise.allSettled(batch)).find((item) => item.status === 'rejected');
      if (failed) throw failed.reason;
    }

    await runner.runFfmpeg(['-framerate', String(fps), '-i', path.join(framesDir, 'frame-%06d.png'),
      '-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-pix_fmt','yuv420p','-y',videoPath],
      { duration:frameCount / fps });
    return { videoPath };
  }, options.cleanupFrames === false);
}

module.exports = { inspectSheet, spritesheetToVideo };
