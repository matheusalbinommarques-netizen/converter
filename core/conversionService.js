// core/conversionService.js
const fs = require('fs');
const path = require('path');
const {
  convertImageToJpeg,
  convertImage,
} = require('../infra/imageConverter');

// Preserva a assinatura usada por samples/test-image-conversion.js.
async function convertPngToJpeg(inputPath, outputDir) {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Arquivo de entrada não encontrado: ${inputPath}`);
  }

  const ext = path.extname(inputPath).toLowerCase();
  if (!['.png', '.jpg', '.jpeg'].includes(ext)) {
    throw new Error('Neste fluxo só aceitamos PNG ou JPG como entrada.');
  }

  return convertImageToJpeg(inputPath, outputDir);
}

async function convertImageWithOptions(inputPath, options = {}) {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Arquivo de entrada não encontrado: ${inputPath}`);
  }

  const ext = path.extname(inputPath).toLowerCase();
  const allowedInput = ['.png', '.jpg', '.jpeg', '.webp'];

  if (!allowedInput.includes(ext)) {
    throw new Error(`Formato de entrada não suportado: ${ext}. Use um destes: ${allowedInput.join(', ')}`);
  }

  return convertImage(inputPath, options);
}

module.exports = {
  convertPngToJpeg,
  convertImageWithOptions,
};
