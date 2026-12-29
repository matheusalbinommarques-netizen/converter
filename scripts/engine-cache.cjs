'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

async function verify(file, expected) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  if (hash.digest('hex') !== expected) throw new Error('SHA-256 divergente em ' + file);
}

async function archiveFor({ url, sha256 }) {
  const cache = path.resolve(__dirname, '../node_modules/.cache');
  const file = path.join(cache, path.basename(new URL(url).pathname));
  fs.mkdirSync(cache, { recursive: true });
  if (fs.existsSync(file)) {
    await verify(file, sha256);
    return file;
  }
  const part = file + '.' + process.pid + '.part';
  try {
    console.log('Baixando', url);
    execFileSync('curl.exe', ['--fail', '--location', '--silent', '--show-error',
      '--retry', '2', '--output', part, url], { windowsHide: true });
    await verify(part, sha256);
    fs.renameSync(part, file);
    return file;
  } finally {
    fs.rmSync(part, { force: true });
  }
}

module.exports = { verify, archiveFor };
