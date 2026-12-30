'use strict';
// Extrai uma imagem administrativa local. Não instala o Office no sistema.
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { office, ghostscript } = require('./engines.json');
const { archiveFor, verify } = require('./engine-cache.cjs');

async function prepare() {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('Use Windows com Node.js x64.');
  await require('./prepare-gs.cjs')();
  const gs = path.resolve(__dirname, '..', ghostscript.source);
  for (const [name, hash] of Object.entries(ghostscript.files)) await verify(path.join(gs, name), hash);
  const version = execFileSync(path.join(gs, 'gswin64c.exe'), ['--version'], { encoding: 'utf8', windowsHide: true });
  if (version.trim() !== ghostscript.version) throw new Error('Versão inesperada do Ghostscript.');
  console.log('Ghostscript', version.trim());

  const archive = await archiveFor(office);
  const runtime = path.resolve(__dirname, '../build/runtime');
  fs.mkdirSync(runtime, {recursive:true});
  const target = path.join(runtime, 'libreoffice');
  const temp = fs.mkdtempSync(path.join(runtime, 'office-'));
  try {
    execFileSync('msiexec.exe', ['/a', archive, '/qn', '/norestart', 'TARGETDIR=' + temp],
      { windowsHide: true, timeout: 600000 });
    for (const file of ['soffice.exe','soffice.bin','version.ini']) {
      if (!fs.statSync(path.join(temp, 'program', file)).size) throw new Error('LibreOffice incompleto.');
    }
    if (fs.existsSync(target)) fs.rmSync(target, { recursive: true, force: true, maxRetries: 3 });
    fs.renameSync(temp, target);
    console.log('LibreOffice', office.version, 'x64');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
  }
}

prepare().catch(error => { console.error(error.message); process.exitCode = 1; });
