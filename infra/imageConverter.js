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
    .flatten({ background: '#ffffff' })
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
  const encode = (w,q) => {
    let pipeline=sharp(inputPath,{animated}).autoOrient();
    if(w) pipeline=pipeline.resize({width:w,withoutEnlargement:true});
    if(options.keepMetadata) pipeline=pipeline.keepMetadata();
    if(ext==='jpg') pipeline=pipeline.flatten({background:options.background ?? '#ffffff'});
    const settings=ext==='png' || !Number.isFinite(q) ? {} : {quality:Math.round(q)};
    return pipeline.toFormat(ext==='jpg'?'jpeg':ext,settings);
  };
  if(!options.targetKB || ext==='png'){
    await encode(width,quality).toFile(outPath);
    return outPath;
  }
  const meta=await sharp(inputPath).metadata();
  const original=meta.orientation>=5 ? meta.height : meta.width;
  let w=Math.min(width || original,original);
  const min=Math.min(original,options.minWidth || 320);
  const target=options.targetKB*1024;
  let best, smallest;
  // Procura a maior largura ensaiada e, nela, a melhor qualidade que cabe.
  for(;;){
    let low=options.minQuality || 40, high=quality || 80;
    let q=high;
    while(low<=high){
      const data=await encode(w,q).toBuffer();
      if(!smallest || data.length<smallest.length) smallest=data;
      if(data.length<=target){best=data;low=q+1;}
      else high=q-1;
      q=Math.floor((low+high)/2);
    }
    if(best || w<=min) break;
    w=Math.max(min,Math.floor(w*.8));
  }
  await fs.promises.writeFile(outPath,best || smallest);
  return best ? outPath : {file:outPath,warning:'Meta inviável nos limites definidos. Reduza a qualidade mínima ou a largura mínima.'};
}

module.exports = {
  convertImageToJpeg,
  convertImage,
};
