'use strict';
// FFmpeg e FFprobe para Windows x64 compartilham as mesmas DLLs no aplicativo.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { createRequire } = require('node:module');
const tool = createRequire(require.resolve('app-builder-lib/package.json'))('7zip-bin').path7za;
const version = '9.1';
const name = `ffmpeg-${version}-full_build-shared`;
const archive = path.resolve(__dirname,'../node_modules/.cache',name+'.7z');
const output = path.resolve(__dirname,'../build/runtime/ffmpeg');
const sha = '6bc6f09cd4379ed914489728044c1e0115861a9d47f7a1c07d71b8bec02708d7';
const url = `https://github.com/GyanD/codexffmpeg/releases/download/${version}/${name}.7z`;
async function prepare() {
  fs.mkdirSync(path.dirname(archive), {recursive:true});
  if (!fs.existsSync(archive)) {
    const part = archive + '.part';
    execFileSync('curl.exe',['--fail','--location','--silent','--show-error','--retry','2','--output',part,url]);
    fs.renameSync(part,archive);
  }
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(archive)) hash.update(chunk);
  if (hash.digest('hex') !== sha) throw new Error(`Arquivo divergente. Confira a origem e renove o cache em ${archive}.`);
  execFileSync(tool,['e',archive,'-o'+output,'-y',...['LICENSE','README.txt','bin/ffmpeg.exe','bin/ffprobe.exe','bin/*.dll'].map(x=>name+'/'+x)]);
  for (const exe of ['ffmpeg.exe','ffprobe.exe']) {
    const banner = execFileSync(path.join(output,exe),['-version'],{windowsHide:true,encoding:'utf8'}).split(/\r?\n/)[0];
    if (!banner.includes('version '+version+'-')) throw new Error(banner);
    console.log(banner);
  }
}
prepare().catch(error=>{ console.error(error.message); process.exitCode=1; });
