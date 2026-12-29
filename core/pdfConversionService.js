// core/pdfConversionService.js
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const { BIN_ROOT } = require('../infra/binaryPaths');
const {
  runWithStagedOutputs,
  withTemporaryDirectory,
  validateOutputName,
} = require('../infra/outputService');

const runner = require('../infra/processRunner');
const ghostscript = path.join(BIN_ROOT, 'gs', 'gswin64c.exe');

async function imagesToPdf(imagePaths, options = {}) {
  if (!Array.isArray(imagePaths) || !imagePaths.length) {
    throw new Error('Selecione ao menos uma imagem para gerar o PDF.');
  }
  const { PDFDocument } = require('pdf-lib');
  const [result] = await runWithStagedOutputs('image-pdf', options, async (staged) => {
    const pdf = await PDFDocument.create();
    for (const inputPath of imagePaths) {
      runner.checkpoint();
      // Abrir uma única vez para não manter descritores do usuário no cache
      // de arquivos da libvips, sobretudo com WebP no Windows.
      const data = await fs.readFile(inputPath);
      const source = sharp(data);
      const meta = await source.metadata();
      // Evitar uma segunda compressão nos JPEGs sem rotação. Para os demais,
      // a conversão sem perdas aplica a orientação EXIF e preserva o canal alfa.
      const originalJpeg = meta.format === 'jpeg' && (!meta.orientation || meta.orientation === 1)
        && meta.space === 'srgb';
      const image = originalJpeg
        ? await pdf.embedJpg(data)
        : await pdf.embedPng(await source.autoOrient().png().toBuffer());
      const pointsPerPixel = 72 / (meta.density || 72);
      const width = image.width * pointsPerPixel;
      const height = image.height * pointsPerPixel;
      const page = pdf.addPage([width, height]);
      page.drawImage(image, { x: 0, y: 0, width, height });
      await image.embed();
    }

    const base = staged.outputName || path.parse(imagePaths[0]).name;
    const name = staged.outputName && /\.pdf$/i.test(base) ? base : base + '.pdf';
    const file = path.join(staged.outputDir, name);
    await fs.writeFile(file, await pdf.save(), { flag: 'wx' });
    return [file];
  });
  return result;
}

// O próprio executável portátil carrega a DLL ao lado dele. Usar um padrão
// relativo evita interpretar o sinal de porcentagem no caminho escolhido.
async function renderPages(pdfPath, dir, dpi) {
  const input = await fs.open(pdfPath, 'r');
  try {
    const header = Buffer.alloc(5);
    await input.read(header, 0, header.length, 0);
    if (!header.equals(Buffer.from('%PDF-'))) throw new Error('O arquivo não contém um PDF válido.');
  } finally {
    await input.close();
  }
  const env = { ...process.env, TMP: dir, TEMP: dir, TMPDIR: dir };
  for (const key of Object.keys(env)) {
    if (/^GS_/i.test(key)) delete env[key];
  }
  const args = [
    '-q', '-dSAFER', '-dBATCH', '-dNOPAUSE', '-dPDFSTOPONERROR', '-dUseCropBox',
    '-sDEVICE=pngalpha', '-dTextAlphaBits=4', '-dGraphicsAlphaBits=4',
    '-r' + dpi, '-sOutputFile=page-%06d.png', '-f', path.resolve(pdfPath),
  ];
  try {
    await runner.runProcess(ghostscript, args, { cwd: dir, env, stage:'Renderizando páginas' });
  } catch (err) {
    if (err.code === 'ENOENT') throw new Error('Ghostscript indisponível. Verifique a instalação do conversor.');
    throw new Error('Não foi possível renderizar o PDF. Verifique se ele abre e se requer senha.', { cause: err });
  }
  const names = (await fs.readdir(dir)).filter((name) => /^page-\d+\.png$/.test(name));
  const number = (name) => parseInt(name.slice(5), 10);
  names.sort((a, b) => number(a) - number(b));
  if (!names.length || names.some((name, index) => number(name) !== index + 1)) {
    throw new Error('Não foi possível renderizar todas as páginas do PDF.');
  }
  return names.map((name) => path.join(dir, name));
}

async function pdfToImages(pdfPath, options = {}) {
  if (!pdfPath) throw new Error('Selecione um PDF.');
  const base = path.parse(pdfPath).name;
  validateOutputName(base);
  const { imageFormat = 'png', dpi = 150, quality = 90 } = options;
  if (!['png', 'jpg', 'jpeg', 'webp'].includes(imageFormat)) {
    throw new Error('Escolha PNG, JPG ou WebP.');
  }
  if (!Number.isInteger(dpi) || dpi < 1 || dpi > 600) {
    throw new Error('Informe uma resolução entre 1 e 600 dpi.');
  }
  if (imageFormat !== 'png' && (!Number.isInteger(quality) || quality < 1 || quality > 100)) {
    throw new Error('Informe uma qualidade entre 1 e 100.');
  }

  return runWithStagedOutputs('pdf-image', options, async (staged) => {
    const folder = path.join(staged.outputDir, base);
    await fs.mkdir(folder);
    return withTemporaryDirectory(staged.outputDir, async (dir) => {
      const pages = await renderPages(pdfPath, dir, dpi);
      const results = [];
      for (const [index, source] of pages.entries()) {
        runner.report('Salvando página ' + (index+1) + ' de ' + pages.length);
        const page = String(index + 1).padStart(3, '0');
        const file = path.join(folder, base + '_page-' + page + '.' + imageFormat);
        if (imageFormat === 'png') {
          await fs.rename(source, file);
        } else {
          const image = sharp(source).withMetadata({ density: dpi });
          if (imageFormat === 'webp') await image.webp({ quality }).toFile(file);
          else await image.flatten({ background: '#fff' }).jpeg({ quality }).toFile(file);
          await fs.unlink(source);
        }
        results.push(file);
      }
      return results;
    });
  });
}

module.exports = { imagesToPdf, pdfToImages, renderPages };
