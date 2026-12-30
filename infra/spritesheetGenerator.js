// infra/spritesheetGenerator.js
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

async function imageMetadata(file) {
  try {
    return await sharp(file).metadata();
  } catch (error) {
    if (!fs.existsSync(file)) {
      throw new Error(`Imagem da spritesheet não encontrada: ${path.basename(file)}.`);
    }
    throw error;
  }
}

/**
 * Gera uma spritesheet simples a partir de várias imagens.
 *
 * @param {string[]} imagePaths - caminhos das imagens (todas do mesmo tamanho).
 * @param {object} options
 * @param {number} [options.columns] - número de colunas (se não passar, tenta quadrado).
 * @param {string} [options.outputDir] - pasta de saída (padrão: pasta da primeira imagem).
 * @param {string} [options.outputName] - nome base do arquivo (sem extensão).
 * @param {number} [options.videoFps] - taxa de quadros do vídeo original.
 *
 * @returns {Promise<{ sheetPath: string, metaPath: string }>}
 */
async function generateSpritesheet(imagePaths, options = {}) {
  if (!Array.isArray(imagePaths) || imagePaths.length === 0) {
    throw new Error('É preciso informar pelo menos uma imagem para gerar a spritesheet.');
  }

  const firstPath = imagePaths[0];
  const firstMeta = await imageMetadata(firstPath);

  if (!firstMeta.width || !firstMeta.height) {
    throw new Error('Não foi possível obter dimensões da primeira imagem.');
  }

  const frameWidth = firstMeta.width;
  const frameHeight = firstMeta.height;
  const frameCount = imagePaths.length;

  // define colunas e linhas
  const columns = options.columns && Number.isFinite(options.columns)
    ? Math.max(1, Math.round(options.columns))
    : Math.ceil(Math.sqrt(frameCount));

  const rows = Math.ceil(frameCount / columns);

  const sheetWidth = frameWidth * columns;
  const sheetHeight = frameHeight * rows;

  // A reconstrução também usa Sharp, cujo limite padrão é 16.383² pixels.
  if (sheetWidth * sheetHeight > 16383 ** 2) {
    throw new Error('Spritesheet grande demais. Reduza a largura, as colunas ou o número de quadros.');
  }

  const outputDir = options.outputDir || path.dirname(firstPath);
  const outputName = options.outputName || 'spritesheet';
  if (path.basename(outputName) !== outputName || /[\\/]/.test(outputName)) {
    throw new Error('Use um nome de spritesheet sem caminho de pasta.');
  }

  const sheetPath = path.join(outputDir, `${outputName}.png`);
  const metaPath = path.join(outputDir, `${outputName}.json`);

  // monta a lista de composites
  const composites = [];

  for (let i = 0; i < frameCount; i++) {
    const imgPath = imagePaths[i];
    if (i > 0) {
      const { width, height } = await imageMetadata(imgPath);
      if (width !== frameWidth || height !== frameHeight) {
        throw new Error(
          `A imagem ${path.basename(imgPath)} mede ${width}×${height}. ` +
          `Todas as imagens devem medir ${frameWidth}×${frameHeight} pixels.`
        );
      }
    }
    const col = i % columns;
    const row = Math.floor(i / columns);

    composites.push({
      input: imgPath,
      left: col * frameWidth,
      top: row * frameHeight,
    });
  }

  // cria imagem base transparente
  await sharp({
    create: {
      width: sheetWidth,
      height: sheetHeight,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .png()
    .toFile(sheetPath);

  // metadados simples
  const meta = {
    frameWidth,
    frameHeight,
    columns,
    rows,
    frameCount,
    frames: imagePaths.map((p, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      return {
        index,
        source: path.basename(p),
        x: col * frameWidth,
        y: row * frameHeight,
        width: frameWidth,
        height: frameHeight,
      };
    }),
  };

  if (Number.isFinite(options.videoFps) && options.videoFps > 0) {
    meta.videoFps = options.videoFps;
  }
  await fs.promises.writeFile(metaPath, JSON.stringify(meta, null, 2), 'utf8');

  return { sheetPath, metaPath };
}

module.exports = {
  generateSpritesheet,
};
