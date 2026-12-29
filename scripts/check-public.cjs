'use strict';
// Descompacta o payload efetivo do NSIS. Nenhuma instalação no Windows.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {collect,ready,targets}=require('./acquire.cjs');
const pkg=require('../package.json');
const target=process.argv.includes('--signpath')?'signpath':process.argv.includes('--test-signing')?'assinatura-teste':'public';
const dir=path.resolve(__dirname,'../dist',target);
const archive=path.join(dir,pkg.build.win.artifactName.replace('$'+'{version}',pkg.version));
const run=(file,args,options={})=>execFileSync(file,args,{stdio:'inherit',windowsHide:true,timeout:1200000,...options});

async function main(){
  if(target==='signpath') run('powershell.exe',['-NoProfile','-NonInteractive','-File','scripts/check-signature.ps1','-SignPath']);
  const root=fs.mkdtempSync(path.join(dir,'verification-'));
  const app=path.join(root,'aplicação');
  const resources=path.join(app,'resources');
  try{
    run(require('7zip-bin').path7za,['x',archive,'-o'+app,'-y','-bd'],{stdio:'pipe'});
    assert(fs.existsSync(path.join(resources,'app.asar')));
    const {digest}=require('./acquire.cjs');
    const exe=pkg.build.productName+'.exe';
    assert.equal(await digest(path.join(app,exe)),await digest(path.join(dir,'win-unpacked',exe)),'Executável incorreto no NSIS');
    assert(!ready(resources));
    const files=fs.readdirSync(resources,{recursive:true});
    assert.deepEqual(files.filter(n=>/\.(node|dll|lib|msi|ttf|otf|exe|tgz|7z)$/i.test(n)),[]);
    for(const dir of [targets(resources).ffmpeg,targets(resources).lo]) assert(!fs.existsSync(dir));
    console.log('OK · instalador público sem motores, binários Sharp, fontes do Office ou runtimes MSVC');
    const cache=path.resolve(__dirname,'../node_modules/.cache');
    await collect(cache,undefined,console.log);
    const where=['--installed',app];
    run(require('electron'),['tests/public-setup.cjs',...where,'--offline',cache]);
    assert(ready(resources),'A primeira configuração não foi concluída.');
    run(process.execPath,['scripts/check-build.cjs','--public','--installer',...process.argv.slice(2),...where]);
    run(require('electron'),['tests/electron-smoke.cjs',...where]);
    run(process.execPath,['tests/bundle-operations.cjs',...where]);
  }finally{
    if(path.dirname(root)===dir && path.basename(root).startsWith('verification-'))
      fs.rmSync(root,{recursive:true,force:true,maxRetries:5});
  }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
