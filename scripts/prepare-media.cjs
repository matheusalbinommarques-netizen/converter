'use strict';
// FFmpeg e FFprobe para Windows x64 compartilham as mesmas DLLs no aplicativo.
const { archiveFor } = require('./engine-cache.cjs');
const path = require('node:path');
const { ffmpeg } = require('./engines.json');
const { execFileSync } = require('node:child_process');
const tool = require('7zip-bin').path7za;
const { version } = ffmpeg;
const name = `ffmpeg-${version}-full_build-shared`;
const output = path.resolve(__dirname,'../build/runtime/ffmpeg');
async function prepare() {
  const archive = await archiveFor(ffmpeg);
  execFileSync(tool,['e',archive,'-o'+output,'-y',...['LICENSE','README.txt','bin/ffmpeg.exe','bin/ffprobe.exe','bin/*.dll'].map(x=>name+'/'+x)]);
  for (const exe of ['ffmpeg.exe','ffprobe.exe']) {
    const banner = execFileSync(path.join(output,exe),['-version'],{windowsHide:true,encoding:'utf8'}).split(/\r?\n/)[0];
    if (!banner.includes('version '+version+'-')) throw new Error(banner);
    console.log(banner);
  }
}
prepare().catch(error=>{ console.error(error.message); process.exitCode=1; });
