// core/docConversionService.js
// Exportações do LibreOffice. O programa pode encerrar com código zero mesmo
// quando não conseguiu ler a entrada. Só aceitamos um documento recém-gerado.
const fs = require('fs/promises');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');
const { promisify } = require('util');
const { pathToFileURL } = require('url');
const { runWithStagedOutputs, withTemporaryDirectory } = require('../infra/outputService');
const { LIBREOFFICE_EXE } = require('../infra/binaryPaths');

const execute = promisify(execFile);
const filters = {
  'docx-pdf': 'pdf:writer_pdf_Export',
  'pptx-pdf': 'pdf:impress_pdf_Export',
  'pptx-image': 'pdf:impress_pdf_Export',
  'xlsx-pdf': 'pdf:calc_pdf_Export',
  'xlsx-image': 'pdf:calc_pdf_Export',
  'pdf-docx': 'docx',
};

async function validateDocument(file, extension) {
  const signature = extension === '.pdf' ? Buffer.from('%PDF-') : Buffer.from([0x50, 0x4b, 3, 4]);
  const header = Buffer.alloc(signature.length);
  const handle = await fs.open(file, 'r').catch((err) => {
    if (err.code !== 'ENOENT') throw err;
    throw new Error('O LibreOffice não gerou o documento. Verifique se o arquivo abre e se requer senha.');
  });
  try {
    await handle.read(header, 0, header.length, 0);
    if (!header.equals(signature)) throw new Error('O LibreOffice gerou um documento inválido.');
  } finally {
    await handle.close();
  }
}

async function convertDocument(kind, inputPath, options = {}) {
  const toImages = kind.endsWith('-image');
  const extension = kind === 'pdf-docx' ? '.docx' : '.pdf';
  const base = path.parse(inputPath).name;

  // Preserva o mesmo isolamento quando o serviço é chamado fora da fila.
  const files = await runWithStagedOutputs(kind, options, async (staged) => {
    const { outputDir, outputName } = staged;
    await withTemporaryDirectory(os.tmpdir(), async (profile) => {
      const args = [
        '-env:UserInstallation=' + pathToFileURL(profile).href,
        '--headless', '--nologo', '--nofirststartwizard',
      ];
      if (kind === 'pdf-docx') args.push('--infilter=writer_pdf_import');
      args.push('--convert-to', filters[kind], '--outdir', outputDir, path.resolve(inputPath));
      try {
        await execute(LIBREOFFICE_EXE, args, { windowsHide: true });
      } catch (err) {
        if (err.code === 'ENOENT') throw new Error('LibreOffice indisponível. Verifique a instalação do conversor.');
        throw new Error('Falha ao executar o LibreOffice. ' + err.message);
      }
    });

    const generated = path.join(outputDir, base + extension);
    await validateDocument(generated, extension);
    if (toImages) return require('./pdfConversionService').pdfToImages(generated, staged);
    if (!outputName) return [generated];

    // O LibreOffice sempre escreve com o nome original. Renomeamos somente
    // esse resultado, dentro da pasta privada e antes de publicá-lo.
    const filename = outputName.toLowerCase().endsWith(extension) ? outputName : outputName + extension;
    const named = path.join(outputDir, filename);
    if (named !== generated) await fs.rename(generated, named);
    return [named];
  });
  return toImages ? files : files[0];
}

module.exports = {
  docxToPdf: (input, options) => convertDocument('docx-pdf', input, options),
  pdfToDocx: (input, options) => convertDocument('pdf-docx', input, options),
  pptxToPdf: (input, options) => convertDocument('pptx-pdf', input, options),
  pptxToImages: (input, options) => convertDocument('pptx-image', input, options),
  xlsxToPdf: (input, options) => convertDocument('xlsx-pdf', input, options),
  xlsxToImages: (input, options) => convertDocument('xlsx-image', input, options),
};
