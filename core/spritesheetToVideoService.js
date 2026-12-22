// core/spritesheetToVideoService.js
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { promisify } = require('node:util');
const execute = promisify(require('node:child_process').execFile);
const { resolveOutputDir, withTemporaryDirectory } = require('../infra/outputService');
const { resolveFfmpegPath } = require('../infra/binaryPaths');

/**
 * Tenta ler metadados JSON gerados pelo spritesheet (do próprio app).
 * Usa: frameWidth, frameHeight, frameCount, videoFps (se tiver).
 * Se não encontrar, lança erro – que será tratado pelo chamador.
 */
async function tryLoadSheetMetaJson(sheetPath) {
  const parsed = path.parse(sheetPath);
  const metaPath = path.join(parsed.dir, `${parsed.name}.json`);

  const raw = await fs.promises.readFile(metaPath, 'utf8');
  const meta = JSON.parse(raw);

  const frameWidth =
    meta.frameWidth ||
    meta.meta?.frameWidth ||
    (meta.frames && meta.frames[0]?.w);

  const frameHeight =
    meta.frameHeight ||
    meta.meta?.frameHeight ||
    (meta.frames && meta.frames[0]?.h);

  const frameCount =
    meta.frameCount ||
    meta.meta?.frameCount ||
    (meta.frames && meta.frames.length);

  const videoFps =
    meta.videoFps ||
    meta.meta?.videoFps ||
    null;

  if (!Number.isSafeInteger(frameWidth) || frameWidth < 1 ||
      !Number.isSafeInteger(frameHeight) || frameHeight < 1) {
    throw new Error(
      'Metadados da spritesheet não possuem frameWidth/frameHeight válidos.'
    );
  }

  return {
    frameWidth,
    frameHeight,
    frameCount: Number.isSafeInteger(frameCount) ? frameCount : 0,
    videoFps,
  };
}

/**
 * Spritesheet (PNG/WEBP + opcional JSON) -> vídeo MP4
 *
 * Saída padrão:
 *   Downloads/Mídias convertidas/Vídeos e áudios criados
 *
 * Modo A) Spritesheet gerada pelo app:
 *   - Usa PNG + JSON (frameWidth, frameHeight, frameCount, videoFps)
 *
 * Modo B) Qualquer spritesheet:
 *   - Se NÃO houver JSON, usa heurística:
 *     - se options.frameWidth/frameHeight existirem, usa
 *     - senão, tenta options.columns/rows/frameCount
 *     - senão, assume strip:
 *       - se w >= h → 1 linha, frames quadrados de tamanho h
 *       - senão     → 1 coluna, frames quadrados de tamanho w
 */
async function spritesheetToVideo(sheetPath, options = {}) {
  if (!fs.existsSync(sheetPath)) {
    throw new Error(`Arquivo de spritesheet não encontrado: ${sheetPath}`);
  }

  const ext = path.extname(sheetPath).toLowerCase();
  const allowedInputs = ['.png', '.webp'];

  if (!allowedInputs.includes(ext)) {
    throw new Error(
      'Modo "Spritesheet → Vídeo": selecione uma spritesheet em PNG ou WEBP.'
    );
  }

  const parsed = path.parse(sheetPath);

  // 1) Metadados reais da imagem (largura/altura da sheet)
  const sheetImage = sharp(sheetPath);
  const { width: sheetWidth, height: sheetHeight, pages } = await sheetImage.metadata();

  if (!sheetWidth || !sheetHeight) {
    throw new Error('Não foi possível obter largura/altura da spritesheet.');
  }

  let frameWidth;
  let frameHeight;
  let frameCount;
  let videoFpsFromJson = null;
  let columns;
  let rows;

  // 2) Primeiro, tenta JSON (modo "perfeito")
  let metaFromJson = false;
  try {
    const meta = await tryLoadSheetMetaJson(sheetPath);
    frameWidth = meta.frameWidth;
    frameHeight = meta.frameHeight;
    frameCount = meta.frameCount;
    videoFpsFromJson = meta.videoFps || null;
    metaFromJson = true;
  } catch { /* Sem metadados válidos, usar a grade informada ou inferida. */ }

  // 3) Se não tiver JSON, usa opções + heurísticas
  if (!metaFromJson) {
    const optFw =
      options.frameWidth && Number.isFinite(options.frameWidth)
        ? Math.max(1, Math.round(options.frameWidth))
        : null;
    const optFh =
      options.frameHeight && Number.isFinite(options.frameHeight)
        ? Math.max(1, Math.round(options.frameHeight))
        : null;
    const optCols =
      options.columns && Number.isFinite(options.columns)
        ? Math.max(1, Math.round(options.columns))
        : null;
    const optRows =
      options.rows && Number.isFinite(options.rows)
        ? Math.max(1, Math.round(options.rows))
        : null;
    const optCount =
      options.frameCount && Number.isFinite(options.frameCount)
        ? Math.max(1, Math.round(options.frameCount))
        : null;

    // 3.1 Se o usuário informar frameWidth/frameHeight, usamos direto
    if (optFw && optFh) {
      frameWidth = optFw;
      frameHeight = optFh;
    }
    // 3.2 Se ele informar só columns, assume frames quadrados em linha
    else if (optCols && !optRows) {
      frameWidth = Math.floor(sheetWidth / optCols);
      frameHeight = frameWidth;
    }
    // 3.3 Se informar só rows, assume frames quadrados em coluna
    else if (optRows && !optCols) {
      frameHeight = Math.floor(sheetHeight / optRows);
      frameWidth = frameHeight;
    }
    // 3.4 Caso não haja nenhuma dica, usa strip quadrada como fallback
    else {
      if (sheetWidth >= sheetHeight) {
        // strip horizontal: 1 linha, n colunas
        frameHeight = sheetHeight;
        frameWidth = sheetHeight;
      } else {
        // strip vertical: 1 coluna, n linhas
        frameWidth = sheetWidth;
        frameHeight = sheetWidth;
      }
    }

    if (!frameWidth || !frameHeight) {
      throw new Error(
        'Não foi possível inferir frameWidth/frameHeight da spritesheet.'
      );
    }

    columns = Math.floor(sheetWidth / frameWidth);
    rows = Math.floor(sheetHeight / frameHeight);

    if (columns <= 0 || rows <= 0) {
      throw new Error(
        `Dimensões incompatíveis entre sheet e frames (heurística). ` +
          `sheet=${sheetWidth}x${sheetHeight}, frame=${frameWidth}x${frameHeight}`
      );
    }

    const maxFrames = columns * rows;
    frameCount =
      optCount && optCount > 0 && optCount <= maxFrames
        ? optCount
        : maxFrames;
  } else {
    // metaFromJson == true
    columns = Math.floor(sheetWidth / frameWidth);
    rows = Math.floor(sheetHeight / frameHeight);

    if (columns <= 0 || rows <= 0) {
      throw new Error(
        `Dimensões incompatíveis entre sheet e frames. ` +
          `sheet=${sheetWidth}x${sheetHeight}, frame=${frameWidth}x${frameHeight}`
      );
    }

    const maxFrames = columns * rows;
    if (!frameCount || frameCount <= 0 || frameCount > maxFrames) {
      frameCount = maxFrames;
    }
  }

  // Respeitar a taxa escolhida na interface. O campo em branco preserva a
  // taxa anotada pelo extrator de vídeo.
  if (options.fps != null && (!Number.isFinite(options.fps) || options.fps <= 0)) {
    throw new Error('Informe uma taxa de quadros positiva.');
  }
  const originalFps = Number.isFinite(videoFpsFromJson) && videoFpsFromJson > 0
    ? videoFpsFromJson
    : 12;
  const fps = options.fps ?? originalFps;
  const outputDir = resolveOutputDir('spritesheet-video', options.outputDir);
  const videoPath = path.join(outputDir, parsed.name + '_rebuild.mp4');

  // untile decodifica a folha uma vez e entrega os quadros diretamente ao
  // codificador, inclusive quando a última linha tem células vazias.
  if (options.cleanupFrames !== false && !(pages > 1)) {
    const filters = [];
    // O WebP pode usar crominância subamostrada, que exige recortes pares.
    if (ext === '.webp' && (frameWidth % 2 || frameHeight % 2)) filters.push('format=rgb24');
    if (columns * frameWidth !== sheetWidth || rows * frameHeight !== sheetHeight) {
      filters.push(`crop=${columns * frameWidth}:${rows * frameHeight}:0:0`);
    }
    filters.push(`untile=${columns}x${rows}`, 'settb=AVTB', `setpts=N/(${fps}*TB)`,
      'pad=ceil(iw/2)*2:ceil(ih/2)*2');
    try {
      await execute(resolveFfmpegPath(), [
        '-nostdin', '-loglevel', 'error', '-threads', '1', '-filter_threads', '1',
        '-i', sheetPath, '-vf', filters.join(','), '-frames:v', String(frameCount),
        '-r', String(fps), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-y', videoPath,
      ], { windowsHide: true });
      return { videoPath };
    } catch (err) {
      // Algumas versões externas do FFmpeg não incluem o filtro untile.
      if (!/No such filter.*untile/i.test(err.stderr || '')) {
        throw new Error('Erro ao reconstruir o vídeo. ' + (err.stderr || err.message));
      }
    }
  }

  const ffmpeg = require('fluent-ffmpeg');
  return withTemporaryDirectory(outputDir, async (framesDir) => {
    // Limitar as decodificações simultâneas e aguardar todas as escritas em
    // andamento antes de remover a pasta, inclusive se uma delas falhar.
    const batchSize = 4;
    for (let start = 0; start < frameCount; start += batchSize) {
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

    await new Promise((resolve, reject) => {
      ffmpeg()
        .setFfmpegPath(resolveFfmpegPath())
        .input(path.join(framesDir, 'frame-%06d.png'))
        .inputFPS(fps)
        .videoFilters('pad=ceil(iw/2)*2:ceil(ih/2)*2')
        .outputOptions(['-c:v libx264', '-pix_fmt yuv420p'])
        .on('error', (err) => reject(new Error('Erro ao reconstruir o vídeo. ' + err.message)))
        .on('end', resolve)
        .save(videoPath);
    });
    return { videoPath };
  }, options.cleanupFrames === false);
}

module.exports = { spritesheetToVideo };
