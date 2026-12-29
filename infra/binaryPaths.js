// infra/binaryPaths.js
// Centraliza os caminhos dos binários embarcados (Windows).

const fs = require('fs');
const path = require('path');

// electron-builder copia extraResources para resources, mesmo sem NODE_ENV.
const root = process.resourcesPath && !process.defaultApp
  ? process.resourcesPath
  : path.resolve(__dirname, '..');
const BIN_ROOT = path.join(root, 'bin', 'win');

// Cada serviço verifica o próprio executável quando a tarefa começa.
const prepared = path.join(root, 'build', 'runtime');
const GHOSTSCRIPT_EXE=path.join(root===process.resourcesPath ? BIN_ROOT : prepared,'gs','gswin64c.exe');
const preparedOffice = path.join(prepared, 'libreoffice', 'program', 'soffice.exe');
const LIBREOFFICE_EXE = root !== process.resourcesPath && fs.existsSync(preparedOffice)
  ? preparedOffice : path.join(BIN_ROOT, 'lo', 'App', 'libreoffice', 'program', 'soffice.exe');
const FFMPEG_EXE = path.join(BIN_ROOT, 'ffmpeg', 'ffmpeg.exe');
const FFPROBE_EXE = path.join(BIN_ROOT, 'ffmpeg', 'ffprobe.exe');

function resolveFfprobePath() {
  if (fs.existsSync(FFPROBE_EXE)) return FFPROBE_EXE;
  if (!process.resourcesPath || process.defaultApp) return require('ffprobe-static').path;
  throw new Error('FFprobe indisponível. Verifique a instalação do conversor.');
}

function resolveFfmpegPath() {
  const custom = process.env.FFMPEG_PATH;
  if (custom && path.isAbsolute(custom) && fs.existsSync(custom)) return custom;
  if (process.platform === 'win32' && fs.existsSync(FFMPEG_EXE)) return FFMPEG_EXE;

  const ffmpegStatic = (!process.resourcesPath || process.defaultApp) && require('ffmpeg-static');
  if (ffmpegStatic && path.isAbsolute(ffmpegStatic) && fs.existsSync(ffmpegStatic)) {
    return ffmpegStatic;
  }
  throw new Error('FFmpeg indisponível. Verifique a instalação do conversor.');
}

module.exports = {
  BIN_ROOT, GHOSTSCRIPT_EXE,
  LIBREOFFICE_EXE,
  resolveFfprobePath,
  FFMPEG_EXE,
  resolveFfmpegPath,
};
