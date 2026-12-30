// SVG com bitmap incorporado. Não há processo de vetorização de contornos.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
if (process.platform === 'win32') sharp.cache({ files:0 });
const { pipeline } = require('node:stream/promises');
const { resolveOutputDir, validateOutputName } = require('../infra/outputService');

async function rasterToSvg(inputPath, options = {}) {
  const meta = await sharp(inputPath).metadata();
  if (!['png','jpeg','webp'].includes(meta.format)) throw new Error('Formato de imagem não suportado.');
  const base = options.outputName || path.parse(inputPath).name;
  const name = /\.svg$/i.test(base) ? base : base + '.svg';
  validateOutputName(name);
  const output = path.join(resolveOutputDir('image-svg', options.outputDir),name);
  const rotated = meta.orientation >= 5;
  const w = rotated ? meta.height : meta.width;
  const h = rotated ? meta.width : meta.height;
  // JPEG e PNG sem rotação mantêm os bytes originais. Normalizar WebP para PNG
  // dá compatibilidade com leitores de SVG que só decodificam JPEG e PNG.
  const normalize = meta.format === 'webp' || meta.orientation > 1 || meta.pages > 1;
  const type = normalize ? 'png' : meta.format;
  const bitmap = normalize ? sharp(inputPath).autoOrient().png() : fs.createReadStream(inputPath);
  // O decoder base64 guarda os bytes de sobra entre os blocos.
  bitmap.setEncoding('base64');
  async function* embed(source) {
    yield `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><image width="${w}" height="${h}" xlink:href="data:image/${type};base64,`;
    yield* source;
    yield '"/></svg>\n';
  }
  await pipeline(bitmap, embed, fs.createWriteStream(output,{flags:'wx'}));
  return output;
}
module.exports = { rasterToSvg };
