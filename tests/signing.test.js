'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {manifest,verifyPayload,setupName,appName}=require('../scripts/signing.cjs');
const {version}=require('../package.json');

async function staging(t){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'uc-sign-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true,maxRetries:3}));
  return dir;
}
test('o manifesto usa o instalador final em ambos os hashes e rejeita versão divergente',async t=>{
  const dir=await staging(t);
  const file=path.join(dir,'latest.yml');
  const data=Buffer.from('instalador com a assinatura final');
  const hash=alg=>createHash(alg).update(data).digest(alg==='sha512'?'base64':'hex');
  await fs.writeFile(path.join(dir,setupName),data);
  const text='version: '+version+'\r\nfiles:\r\n  - url: '+setupName+'\r\n    sha512: anterior\r\n    size: 1\r\npath: '+setupName+'\r\nsha512: anterior\r\n';
  await fs.writeFile(file,text);
  await manifest(dir);
  assert.equal(await fs.readFile(file,'utf8'),text.replaceAll('anterior',hash('sha512')).replace('size: 1','size: '+data.length));
  assert.equal(await fs.readFile(path.join(dir,'SHA256SUMS.txt'),'utf8'),hash('sha256')+'  '+setupName+'\n');
  await fs.writeFile(file,text.replace('version: '+version,'version: 0.0.0'));
  await assert.rejects(manifest(dir),/Manifesto inesperado/);
});
test('uma cópia diferente do aplicativo dentro do pacote interrompe a entrega',async t=>{
  const dir=await staging(t);
  const unpacked=path.join(dir,'win-unpacked');
  await fs.mkdir(unpacked);
  const file=path.join(unpacked,appName);
  await fs.writeFile(file,'aplicativo');
  execFileSync(require('7zip-bin').path7za,['a','-t7z',path.join(dir,setupName),appName],{cwd:unpacked,windowsHide:true});
  await verifyPayload(dir);
  await fs.writeFile(file,'outro aplicativo');
  await assert.rejects(verifyPayload(dir),/outra cópia/);
});
