'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const pkg=require('../package.json');
const config=require('../scripts/public-build.cjs');
const engines=require('../scripts/engines.json');
const {packages,targets,ready,provision,nameOf}=require('../scripts/acquire.cjs');

test('a edição pública só transporta avisos do Ghostscript e os dados de OCR como recursos de conversão',()=>{
  assert.equal(config.extraMetadata.acquireEngines,true);
  assert.notEqual(config.directories.output,pkg.build.directories.output);
  assert.equal(config.nsis.allowElevation,false);
  assert.equal(config.nsis.packElevateHelper,false);
  assert.equal(require('../scripts/electron-sources.cjs').version,pkg.devDependencies.electron);
  assert.deepEqual(config.extraResources.map(x=>x.to).sort(),['bin/win/gs','bin/win/ocr/por.traineddata.gz']);
  assert.deepEqual(config.extraResources.find(x=>x.to==='bin/win/gs').filter,['LICENSE','COPYING']);
  assert.match(pkg.scripts['dist:signed'],/signed-public-build/);
  assert.deepEqual(require('../scripts/signed-public-build.cjs'),{...config,forceCodeSigning:true});
  assert.equal(pkg.license,'ISC');
});
test('os componentes externos têm URLs HTTPS, hash, versão, licença e referência de fonte',()=>{
  for(const key of packages){
    const e=engines[key];
    assert(e.license && e.version);
    for(const url of [e.url,e.sourceUrl]) assert.equal(new URL(url).protocol,'https:');
    assert.match(e.sha256,/^[a-f0-9]{64}$/);
  }
  const locked=require('../package-lock.json').packages['node_modules/@img/sharp-win32-x64'];
  assert.equal(engines.native.version,locked.version);
  assert.equal(engines.native.url,locked.resolved);
});
test('a preparação offline rejeita arquivos ausentes ou adulterados sem tocar em dados anteriores',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'uc-public-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true,maxRetries:3}));
  const offline=path.join(root,'mídia'),res=path.join(root,'resources');
  await fs.mkdir(offline);
  await fs.mkdir(res);
  await fs.mkdir(targets(res).gs,{recursive:true});
  const keep=path.join(targets(res).gs,'COPYING');
  await fs.writeFile(keep,'aviso');
  await assert.rejects(provision(res,offline),/Falta o arquivo/);
  const input=path.join(offline,nameOf(engines.extractor));
  await fs.writeFile(input,'incompleto');
  await assert.rejects(provision(res,offline),/SHA-256 divergente/);
  assert.equal(await fs.readFile(keep,'utf8'),'aviso');
  assert.equal(await fs.readFile(input,'utf8'),'incompleto');
  assert.deepEqual(await fs.readdir(res),['bin']);
  assert(!ready(res));
});
