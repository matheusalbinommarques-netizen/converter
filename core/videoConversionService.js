// core/videoConversionService.js
// Responsável por:
// - extrair áudio MP3 de vídeo (já usado pelo app)
// - conversão de áudio -> áudio (audio-convert)
// - conversão de vídeo -> vídeo (video-convert)

const { spawn } = require('child_process');
const fs = require('fs');
const { resolveFfmpegPath } = require('../infra/binaryPaths');
const { resolveOutputPath } = require('../infra/outputService');

function runFfmpeg(args) {
  const ffmpegPath = resolveFfmpegPath();

  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, ['-loglevel', 'error', ...args], {
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    });
    let stderr = '';

    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-4096);
    });

    child.on('error', (err) => {
      reject(new Error(`Falha ao executar ffmpeg: ${err.message}`));
    });

    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`FFmpeg retornou código ${code}. ${stderr.trim()}`));
      } else {
        resolve();
      }
    });
  });
}

/**
 * VÍDEO -> MP3 (já usado pelo app)
 */
async function extractAudioAsMp3(videoPath, options = {}) {
  if (!fs.existsSync(videoPath)) {
    throw new Error(`Arquivo de vídeo não encontrado: ${videoPath}`);
  }

  const outputPath = resolveOutputPath({
    kind: 'video-mp3',
    inputPath: videoPath,
    outputDir: options.outputDir,
    extension: 'mp3',
    postfix: 'audio',
  });

  const bitrate = options.bitrate || '192k';

  const args = [
    '-y',
    '-i',
    videoPath,
    '-vn',
    '-acodec',
    'libmp3lame',
    '-b:a',
    bitrate,
    outputPath,
  ];

  await runFfmpeg(args);
  return outputPath;
}

/**
 * ÁUDIO -> ÁUDIO
 *
 * options:
 *  - targetFormat: 'mp3' | 'wav' | 'ogg' | 'flac' | 'aac' | 'm4a'
 *  - bitrate: ex: '128k', '192k', '320k'
 */
async function convertAudioFormat(audioPath, options = {}) {
  if (!fs.existsSync(audioPath)) {
    throw new Error(`Arquivo de áudio não encontrado: ${audioPath}`);
  }

  const targetFormat = (options.targetFormat || 'mp3').replace(/^\./, '').toLowerCase();
  if (!['mp3', 'wav', 'ogg', 'oga', 'flac', 'aac', 'm4a'].includes(targetFormat)) {
    throw new Error('Formato de áudio de saída inválido.');
  }
  const bitrate = options.bitrate || '192k';

  const outputPath = resolveOutputPath({
    kind: 'audio-convert',
    inputPath: audioPath,
    outputDir: options.outputDir,
    extension: '.' + targetFormat,
    postfix: targetFormat,
  });

  const args = ['-y', '-i', audioPath, '-vn'];

  // Codecs básicos por formato
  if (targetFormat === 'mp3') {
    args.push('-acodec', 'libmp3lame');
  } else if (targetFormat === 'ogg' || targetFormat === 'oga') {
    args.push('-acodec', 'libvorbis');
  } else if (targetFormat === 'aac' || targetFormat === 'm4a') {
    args.push('-acodec', 'aac', '-strict', '-2');
  } else if (targetFormat === 'flac') {
    args.push('-acodec', 'flac');
  } else if (targetFormat === 'wav') {
    // PCM padrão
    args.push('-acodec', 'pcm_s16le');
  }

  if (targetFormat !== 'wav' && targetFormat !== 'flac') {
    // Formatos comprimidos usam bitrate
    args.push('-b:a', bitrate);
  }

  args.push(outputPath);

  await runFfmpeg(args);
  return outputPath;
}

/**
 * VÍDEO -> VÍDEO
 *
 * options:
 *  - targetFormat: 'mp4' | 'webm' | 'mkv' (default: 'mp4')
 *  - width / height: o lado omitido é calculado a partir da proporção original
 *  - crf: qualidade (H.264/VP9) - menor é melhor (e maior arquivo). Default: 23.
 *  - preset: 'ultrafast'...'veryslow' (default: 'medium')
 *  - removeAudio: boolean (true para tirar áudio)
 */
async function transcodeVideo(videoPath, options = {}) {
  if (!fs.existsSync(videoPath)) {
    throw new Error(`Arquivo de vídeo não encontrado: ${videoPath}`);
  }

  const targetFormat = (options.targetFormat || 'mp4').replace(/^\./, '').toLowerCase();
  const h264 = ['mp4', 'mov', 'mkv'].includes(targetFormat);
  if (!h264 && targetFormat !== 'webm') {
    throw new Error('Formato de vídeo de saída inválido.');
  }
  const { width, height } = options;
  for (const size of [width, height]) {
    if (size == null) continue;
    if (!Number.isInteger(size) || size <= 0) {
      throw new Error('Use números inteiros positivos para a largura e a altura.');
    }
    if (h264 && size % 2 !== 0) {
      throw new Error('Para vídeo H.264, escolha valores pares de largura e altura.');
    }
  }
  const ext = '.' + targetFormat;

  const outputPath = resolveOutputPath({
    kind: 'video-convert',
    inputPath: videoPath,
    outputDir: options.outputDir,
    extension: ext,
    postfix: targetFormat,
  });

  const args = ['-y', '-i', videoPath];

  if (options.removeAudio) {
    args.push('-an');
  }

  if (width || height) {
    const auto = h264 ? -2 : -1;
    args.push('-vf', `scale=${width ?? auto}:${height ?? auto}`);
  } else if (h264) {
    // yuv420p exige lados pares. Preserva os pixels de originais com lado ímpar.
    args.push('-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2');
  }

  const crf = options.crf != null ? String(options.crf) : '23';
  const preset = options.preset || 'medium';

  if (h264) {
    args.push('-c:v', 'libx264', '-preset', preset, '-crf', crf, '-pix_fmt', 'yuv420p');
  } else if (targetFormat === 'webm') {
    args.push('-c:v', 'libvpx-vp9', '-crf', options.crf != null ? String(options.crf) : '30');
    if (options.bitrate) {
      args.push('-b:v', options.bitrate);
    } else {
      args.push('-b:v', '0'); // modo CRF
    }
  }

  args.push(outputPath);

  await runFfmpeg(args);
  return outputPath;
}

module.exports = {
  extractAudioAsMp3,
  convertAudioFormat,
  transcodeVideo,
};
