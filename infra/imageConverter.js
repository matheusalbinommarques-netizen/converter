// infra/imageConverter.js
// Conversões de imagem (PNG/JPG/WEBP etc.) usando sharp
// Agora 100% integradas com outputService (Mídias convertidas).

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { resolveOutputDir } = require('./outputService');

// No Windows, um arquivo aberto pelo cache do libvips pode impedir que o
// usuário mova a entrada ou que a fila remova sua pasta temporária.
if (process.platform === 'win32') sharp.cache({ files: 0 });

/**
 * Garante que o input existe.
 */
function assertInputExists(inputPath) {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Arquivo de entrada não encontrado: ${inputPath}`);
  }
}

/**
 * Converte uma imagem para JPEG “simples” (MVP antigo).
 * Se outputDir não for passado, usa:
 *   Downloads/Mídias convertidas/Imagens convertidas
 */
async function convertImageToJpeg(inputPath, outputDir) {
  assertInputExists(inputPath);

  const finalOutputDir = resolveOutputDir('image', outputDir);

  const baseName = path.basename(inputPath, path.extname(inputPath));
  const outPath = path.join(finalOutputDir, `${baseName}.jpg`);

  await sharp(inputPath)
    .autoOrient()
    .jpeg({
      quality: 80,
      mozjpeg: true,
    })
    .toFile(outPath);

  return outPath;
}

/**
 * Conversão genérica de imagem:
 * - targetFormat: 'jpg' | 'jpeg' | 'png' | 'webp'
 * - quality: 1–100 para JPEG e WebP (opcional)
 * - width: px (opcional)
 * - outputDir: opcional (se não vier, vai para Imagens convertidas)
 */
async function convertImage(inputPath, options = {}) {
  assertInputExists(inputPath);

  const {
    targetFormat = 'webp',
    quality,
    width,
    outputDir,
  } = options;

  const normalizedFormat = String(targetFormat).toLowerCase();
  const allowedFormats = ['jpg', 'jpeg', 'png', 'webp'];

  if (!allowedFormats.includes(normalizedFormat)) {
    throw new Error(
      `Formato de saída inválido: ${normalizedFormat}. Use: ${allowedFormats.join(
        ', '
      )}`
    );
  }

  const finalOutputDir = resolveOutputDir('image', outputDir);

  const baseName = path.basename(inputPath, path.extname(inputPath));
  const ext =
    normalizedFormat === 'jpeg' || normalizedFormat === 'jpg'
      ? 'jpg'
      : normalizedFormat;
  const outPath = path.join(finalOutputDir, `${baseName}.${ext}`);

  const animated = ext === 'webp' && path.extname(inputPath).toLowerCase() === '.webp';
  let pipeline = sharp(inputPath, { animated }).autoOrient();

  if (width && Number.isFinite(width)) {
    pipeline = pipeline.resize({
      width: Math.max(1, Math.round(width)),
      withoutEnlargement: true,
    });
  }

  const formatOptions = {};
  // Em PNG, definir quality ativa a quantização de paleta até no valor 100.
  if (ext !== 'png' && Number.isFinite(quality) && quality >= 1 && quality <= 100) {
    formatOptions.quality = Math.round(quality);
  }

  await pipeline.toFormat(ext === 'jpg' ? 'jpeg' : ext, formatOptions).toFile(outPath);
  return outPath;
}

module.exports = {
  convertImageToJpeg,
  convertImage,
};
