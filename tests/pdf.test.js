const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PDFDocument } = require('pdf-lib');
const sharp = require('sharp');
const { imagesToPdf, pdfToImages } = require('../core/pdfConversionService');
const { BIN_ROOT } = require('../infra/binaryPaths');

function temporaryFolder(t) {
  const parent = path.resolve(os.tmpdir());
  const home = fs.mkdtempSync(path.join(parent, 'converter-pdf-test-'));
  t.mock.method(os, 'homedir', () => home);
  t.after(() => {
    assert.equal(path.dirname(home), parent);
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 3 });
  });
  return home;
}

async function images(dir) {
  const first = path.join(dir, 'cor.webp');
  const second = path.join(dir, 'foto.jpg');
  const third = path.join(dir, 'capa.png');
  const fourth = path.join(dir, 'outro.jpg');
  function frame(background) {
    return sharp({ create: { width: 80, height: 60, channels: 4, background } });
  }
  await frame({ r: 220, g: 0, b: 0, alpha: 0.5 }).webp({ lossless: true }).toFile(first);
  await frame('blue').withMetadata({ orientation: 6, density: 72 }).jpeg().toFile(second);
  await frame('green').withMetadata({ density: 144 }).png().toFile(third);
  await frame('red').jpeg().toFile(fourth);
  return [first, second, third, fourth];
}

test('um PDF por lote com proporção, orientação EXIF, densidade e ordem das imagens', async (t) => {
  const outputDir = temporaryFolder(t);
  const files = await images(outputDir);
  const filename = await imagesToPdf(files, { outputDir, outputName: 'meu álbum.pdf' });
  assert.equal(path.basename(filename), 'meu álbum.pdf');
  const document = await PDFDocument.load(fs.readFileSync(filename));
  assert.deepEqual(document.getPages().map((p) => [p.getWidth(), p.getHeight()]), [
    [80, 60], [60, 80], [40, 30], [80, 60],
  ]);
  const second = await imagesToPdf([files[0]], { outputDir, outputName: 'meu álbum' });
  assert.equal(path.basename(second), 'meu álbum (2).pdf');
});

test('entrada inválida não publica páginas nem altera um resultado anterior', async (t) => {
  const outputDir = temporaryFolder(t);
  const pdf = path.join(outputDir, 'carta.pdf');
  fs.writeFileSync(pdf, 'documento incompleto');
  await assert.rejects(pdfToImages(pdf, { outputDir }), /PDF válido/);
  await assert.rejects(pdfToImages(pdf, { outputDir, imageFormat: 'bmp' }), /PNG/);
  await assert.rejects(pdfToImages(pdf, { outputDir, dpi: -1 }), /resolução/);
  assert.deepEqual(fs.readdirSync(outputDir), ['carta.pdf']);
  assert.equal(fs.readFileSync(pdf, 'utf8'), 'documento incompleto');
});

test('Ghostscript portátil gera todas as páginas em ordem, com DPI e transparência', {
  skip: process.platform !== 'win32' || !fs.existsSync(path.join(BIN_ROOT, 'gs', 'gswin64c.exe'))
    ? 'Requer o Ghostscript portátil do pacote Windows' : false,
}, async (t) => {
  const outputDir = temporaryFolder(t);
  const before = process.env.PATH;
  t.after(() => { process.env.PATH = before; });
  process.env.PATH = '';
  const sources = await images(outputDir);
  const base = 'coração 50% 藍';
  const pdf = await imagesToPdf(sources.slice(0, 2), { outputDir, outputName: base });
  for (const [i, imageFormat] of ['png', 'jpg', 'webp'].entries()) {
    const files = await pdfToImages(pdf, { outputDir, imageFormat, dpi: 144, quality: 92 });
    const folder = path.join(outputDir, i === 0 ? base : base + ' (' + (i + 1) + ')');
    assert.deepEqual(files, ['001', '002'].map((number) =>
      path.join(folder, base + '_page-' + number + '.' + imageFormat)));
    for (const [index, file] of files.entries()) {
      const image = sharp(fs.readFileSync(file));
      const meta = await image.metadata();
      assert.equal(meta.format, imageFormat === 'jpg' ? 'jpeg' : imageFormat);
      assert.deepEqual([meta.width, meta.height], index ? [120, 160] : [160, 120]);
      if (imageFormat !== 'webp') assert.equal(meta.density, 144);
      const data = await image.ensureAlpha().raw().toBuffer();
      if (index === 1) assert.ok(data[2] > 240 && data[0] < 20);
      else if (imageFormat === 'jpg') assert.ok(data[0] > 225 && data[1] > 115 && data[1] < 140);
      else assert.equal(data[3], 128);
    }
  }
  assert.equal(process.env.PATH, '');
  assert.equal(fs.readdirSync(outputDir).some((f) => f.startsWith('.uc-')), false);
});
