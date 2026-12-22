// infra/outputService.js
// Responsável por decidir ONDE salvar os arquivos gerados pelo conversor.
//
// Estrutura de pastas:
//
//   Downloads/
//     Mídias convertidas/
//       Imagens convertidas/
//       Gifs criados/
//       Videos e audios criados/
//       Spritesheets criados/
//       PDFs criados/
//       DOCX criados/
//       Midias diversas/   (fallback)

const fs = require('fs');
const path = require('path');
const os = require('os');

// Nome da pasta raiz dentro de Downloads
const BASE_FOLDER_NAME = 'Mídias convertidas';

/**
 * Garante que um diretório existe.
 */
function ensureDir(dir) {
  if (!dir) return;
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/**
 * Retorna a pasta raiz onde todas as mídias convertidas serão salvas.
 * Exemplo:
 *   Downloads\Mídias convertidas
 */
function getBaseOutputDir() {
  const downloadsDir = path.join(os.homedir(), 'Downloads');
  const baseDir = path.join(downloadsDir, BASE_FOLDER_NAME);
  ensureDir(baseDir);
  return baseDir;
}

/**
 * Dado o tipo de conversão (kind), retorna o nome da subpasta
 * dentro de "Mídias convertidas".
 *
 * Mapeamento:
 * - image                → Imagens convertidas
 * - pdf-image            → Imagens convertidas (páginas do PDF viram imagens)
 * - pptx-image           → Imagens convertidas (slides em imagens)
 * - xlsx-image           → Imagens convertidas (planilhas em imagens)
 * - image-svg            → Imagens convertidas (bitmap -> SVG)
 * - video-gif            → Gifs criados
 * - video-mp3            → Videos e audios criados
 * - audio-convert        → Videos e audios criados (áudios reprocessados)
 * - video-convert        → Videos e audios criados (vídeos reprocessados)
 * - spritesheet          → Spritesheets criados
 * - video-spritesheet    → Spritesheets criados
 * - spritesheet-video    → Videos e audios criados   (gera vídeo)
 * - image-pdf            → PDFs criados
 * - docx-pdf             → PDFs criados
 * - pptx-pdf             → PDFs criados
 * - xlsx-pdf             → PDFs criados
 * - pdf-docx             → DOCX criados
 * - default / outros     → Midias diversas
 */
function getSubfolderNameForKind(kind) {
  switch (kind) {
    case 'image':
    case 'pdf-image':
    case 'pptx-image':
    case 'xlsx-image':
    case 'image-svg':
      return 'Imagens convertidas';

    case 'video-gif':
      return 'Gifs criados';

    case 'video-mp3':
    case 'audio-convert':
    case 'video-convert':
    case 'spritesheet-video': // vídeos reconstruídos a partir de spritesheet
      // ASCII para evitar problema no ffmpeg com acentos no Windows
      return 'Videos e audios criados';

    case 'spritesheet':
    case 'video-spritesheet':
      return 'Spritesheets criados';

    case 'image-pdf':
    case 'docx-pdf':
    case 'pptx-pdf':
    case 'xlsx-pdf':
      return 'PDFs criados';

    case 'pdf-docx':
      return 'DOCX criados';

    default:
      return 'Midias diversas';
  }
}

/**
 * Retorna o diretório final (já com subpasta por tipo).
 * Exemplo:
 *   Downloads\Mídias convertidas\Spritesheets criados
 */
function getOutputDirForKind(kind) {
  const base = getBaseOutputDir();
  const subfolder = getSubfolderNameForKind(kind);
  const finalDir = path.join(base, subfolder);

  ensureDir(finalDir);
  return finalDir;
}

/**
 * Normaliza a extensão (com ponto).
 */
function normalizeExt(ext) {
  if (!ext) return '';
  if (ext.startsWith('.')) return ext;
  return '.' + ext;
}

/**
 * Gera um nome de arquivo de saída a partir do input, adicionando um sufixo opcional.
 * Ex.:
 *   input: "video.mp4", postfix: "gif", ext: ".gif"
 *   => "video_gif.gif"
 */
function buildOutputFileName(inputPath, postfix, ext) {
  const baseName = path.basename(inputPath, path.extname(inputPath));
  const safeExt = normalizeExt(ext);
  const suffix = postfix ? `_${postfix}` : '';
  return baseName + suffix + safeExt;
}

/**
 * Função genérica para resolver o caminho final de saída.
 *
 * @param {Object} params
 *   - kind: tipo de conversão ("image", "video-gif", "video-mp3", "spritesheet", etc.)
 *   - inputPath: caminho do arquivo de entrada (para basear o nome)
 *   - extension: extensão de saída ("png", "gif", "mp4", "mp3", ... )
 *   - postfix: sufixo opcional para diferenciar (ex.: "sheet", "gif", "mp3")
 *
 * @returns {string} Caminho completo do arquivo de saída.
 */
function resolveOutputPath({ kind, inputPath, extension, postfix, outputDir }) {
  if (!kind || !inputPath) {
    throw new Error('Informe o tipo de conversão e o arquivo de entrada.');
  }
  const fileName = buildOutputFileName(inputPath, postfix, extension);
  validateOutputName(fileName);
  return path.join(resolveOutputDir(kind, outputDir), fileName);
}

function resolveOutputDir(kind, outputDir) {
  if (!outputDir) return getOutputDirForKind(kind);
  if (typeof outputDir !== 'string' || !path.isAbsolute(outputDir)) {
    throw new Error('Escolha uma pasta de destino válida.');
  }
  const dir = path.resolve(outputDir);
  ensureDir(dir);
  return dir;
}

// O nome personalizado representa somente um arquivo, nunca uma subpasta.
function validateOutputName(name) {
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    /[<>:"/\\|?*\x00-\x1f]|[. ]$/.test(name) ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)
  ) {
    throw new Error('Escolha um nome de arquivo válido, sem caminhos ou caracteres reservados.');
  }
}

// Só esta função remove a pasta que ela própria criou. O callback pode falhar
// antes de devolver qualquer caminho, inclusive durante a extração de quadros.
async function withTemporaryDirectory(parent, run, keep = false) {
  const root = path.resolve(parent);
  await fs.promises.mkdir(root, { recursive: true });
  const dir = await fs.promises.mkdtemp(path.join(root, '.uc-'));
  let completed = false;
  try {
    const result = await run(dir);
    completed = true;
    return result;
  } finally {
    if ((!keep || !completed) && path.dirname(dir) === root) {
      await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 3 })
        .catch((err) => console.warn('Falha ao remover pasta temporária:', err.message));
    }
  }
}

// Um link publica os bytes já prontos de uma só vez, sem substituir um arquivo.
// Volumes sem suporte a links usam cópia com criação exclusiva.
async function publishFile(source, target) {
  try {
    await fs.promises.link(source, target);
  } catch (err) {
    if (!['EXDEV', 'EPERM', 'ENOTSUP', 'ENOSYS', 'EINVAL'].includes(err.code)) throw err;
    await fs.promises.copyFile(source, target, fs.constants.COPYFILE_EXCL);
  }
}

async function publishOutputs(dir, staging, files) {
  if (!Array.isArray(files) || !files.length) {
    throw new Error('O conversor não gerou nenhum arquivo.');
  }
  const folder = path.dirname(files[0]);
  const nested = folder !== staging;
  if (nested && (path.dirname(folder) !== staging || !(await fs.promises.lstat(folder)).isDirectory())) {
    throw new Error('Pasta de saída inesperada.');
  }
  for (const file of files) {
    if (path.resolve(file) !== file || path.dirname(file) !== folder) {
      throw new Error('O conversor retornou um caminho inesperado.');
    }
    const stat = await fs.promises.lstat(file);
    if (!stat.isFile() || !stat.size) throw new Error('O conversor gerou um arquivo vazio ou inválido.');
  }
  const names = files.map((file) => path.parse(file));
  if (new Set(names.map((name) => name.base.toLowerCase())).size !== files.length) {
    throw new Error('O conversor retornou arquivos com nomes repetidos.');
  }

  for (let attempt = 1; ; attempt++) {
    const suffix = attempt === 1 ? '' : ' (' + attempt + ')';
    const destination = nested ? path.join(dir, path.basename(folder) + suffix) : dir;
    const published = [];
    let createdFolder = false;
    try {
      if (nested) {
        // As páginas de um mesmo documento ficam sempre na mesma pasta.
        await fs.promises.mkdir(destination);
        createdFolder = true;
      }
      for (const [index, source] of files.entries()) {
        const { base, name, ext } = names[index];
        const target = path.join(destination, nested ? base : name + suffix + ext);
        await publishFile(source, target);
        published.push(target);
      }
      return published;
    } catch (err) {
      // Desfazer apenas o que esta tentativa publicou. PNG e JSON precisam do
      // mesmo sufixo mesmo quando a colisão ocorre só no segundo arquivo.
      for (const target of published) await fs.promises.unlink(target);
      if (createdFolder) await fs.promises.rmdir(destination);
      if (err.code !== 'EEXIST' && err.code !== 'EISDIR') throw err;
    }
  }
}

// A fila e os serviços com uso avulso podem aplicar a mesma proteção.
// Uma conversão de Office iniciada pela fila só precisa publicar uma vez.
const activeOptions = new WeakSet();

async function runWithStagedOutputs(kind, options, convert) {
  if (activeOptions.has(options)) return convert(options);
  if (options.outputName) validateOutputName(options.outputName);
  for (const format of [options.targetFormat, options.imageFormat]) {
    if (format && !/^\.?[a-z0-9]+$/i.test(format)) throw new Error('Formato de saída inválido.');
  }
  const dir = resolveOutputDir(kind, options.outputDir);
  return withTemporaryDirectory(dir, async (staging) => {
    const staged = { ...options, outputDir: staging };
    activeOptions.add(staged);
    try {
      const files = await convert(staged);
      return await publishOutputs(dir, staging, files);
    } finally {
      activeOptions.delete(staged);
    }
  });
}

module.exports = {
  getBaseOutputDir,
  getOutputDirForKind,
  getSubfolderNameForKind,
  resolveOutputDir,
  resolveOutputPath,
  runWithStagedOutputs,
  validateOutputName,
  withTemporaryDirectory,
};
