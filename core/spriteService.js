// core/spriteService.js
const path = require('path');
const { generateSpritesheet } = require('../infra/spritesheetGenerator');
const { resolveOutputDir } = require('../infra/outputService');

/**
 * Regras de negócio para geração de spritesheet (a partir de imagens).
 *
 * Saída padrão (quando options.outputDir não é informado):
 *   Downloads/Mídias convertidas/Spritesheets criados
 */
async function buildSpritesheetFromImages(imagePaths, options = {}) {
  if (!Array.isArray(imagePaths) || imagePaths.length === 0) {
    throw new Error('Informe pelo menos uma imagem.');
  }

  const resolvedPaths = imagePaths.map((p) => path.resolve(p));
  return generateSpritesheet(resolvedPaths, {
    ...options,
    outputDir: resolveOutputDir('spritesheet', options.outputDir),
  });
}

module.exports = {
  buildSpritesheetFromImages,
};
