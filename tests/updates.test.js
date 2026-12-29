'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const {Updates,parseManifest}=require('../infra/updates');
const bytes=Buffer.from('pacote de teste sem código executável');
const sha=createHash('sha512').update(bytes).digest('base64');
const manifest=v=>'version: '+v+'\r\npath: UniversalConverter-Setup-'+v+'-x64.exe\r\nsha512: '+sha+'\r\n';
test('seleciona a versão estável por componentes e recusa nomes e versões divergentes',()=>{
  assert.equal(parseManifest(manifest('1.0.0'),'1.0.0'),null);
  assert.equal(parseManifest(manifest('1.0.0'),'1.0.1-beta.4'),null);
  assert.equal(parseManifest(manifest('1.0.0'),'1.0.0-beta.4').version,'1.0.0');
  assert.match(parseManifest(manifest('1.10.0'),'1.9.2').url,/\/v1\.10\.0\/UniversalConverter-Setup-1\.10\.0-x64\.exe$/);
  assert.throws(()=>parseManifest(manifest('2.0.0-beta.1'),'1.0.0'));
  assert.throws(()=>parseManifest(manifest('2.0.0').replace('x64','x86'),'1.0.0'));
});
async function setup(t,extra={}){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'uc-update-'));
  const folder=path.join(root,'updates');
  await fs.mkdir(folder);
  t.after(()=>fs.rm(root,{recursive:true,force:true,maxRetries:3}));
  const calls=[];
  const update=new Updates({folder,local:'1.0.0-beta.4',busy:()=>false,
    request:async url=>url.endsWith('.yml') ? {text:()=>manifest('1.0.0')} : {body:[bytes.subarray(0,5),bytes.subarray(5)]},
    verify:async (file,version)=>{assert.equal(version,'1.0.0');assert.deepEqual(await fs.readFile(file),bytes);calls.push('verificação');},
    launch:async file=>{assert.equal(path.dirname(file),folder);calls.push('instalação');},...extra});
  await update.check();
  return {update,calls,folder};
}
test('consulta offline não interrompe o uso nem oferece instalador',async t=>{
  const {update,calls}=await setup(t,{request:async()=>{throw Error('offline');}});
  assert.match(update.status.message,/offline/);
  await assert.rejects(update.download());
  assert.deepEqual(calls,[]);
});
test('descarta download interrompido e restos de outra tentativa sem tocar nos demais arquivos',async t=>{
  const {update,calls,folder}=await setup(t);
  await fs.writeFile(path.join(folder,randomUUID()+'.part.exe'),'resto');
  await fs.writeFile(path.join(folder,'preservar.txt'),'dados');
  async function* broken(){yield bytes.subarray(0,5);throw Error('interrupção');}
  const request=update.request;
  update.request=async()=>({body:broken()});
  await assert.rejects(update.download(),/interrupção/);
  assert.deepEqual(await fs.readdir(folder),['preservar.txt']);
  await assert.rejects(update.install());
  assert.deepEqual(calls,[]);
  update.request=request;
  assert.equal((await update.download()).ready,true);
});
test('recusa conteúdo alterado, editor rejeitado e instalação sem validação',async t=>{
  const {update,calls,folder}=await setup(t);
  const request=update.request;
  update.request=async()=>({body:[Buffer.from('alterado')]});
  await assert.rejects(update.download(),/divergente/);
  update.request=request;
  update.verify=async()=>{throw Error('editor incorreto');};
  await assert.rejects(update.download(),/editor incorreto/);
  assert.deepEqual(await fs.readdir(folder),[]);
  await assert.rejects(update.install());
  assert.deepEqual(calls,[]);
});
test('verifica novamente o instalador e bloqueia a atualização com atividade antes ou durante a validação',async t=>{
  const {update,calls}=await setup(t);
  await update.download();
  assert.equal((await update.check()).ready,true);
  update.busy=()=>true;
  await assert.rejects(update.install(),/fila/);
  let checks=0;
  update.busy=()=>++checks===2;
  await assert.rejects(update.install(),/fila/);
  update.busy=()=>false;
  await fs.appendFile(update.candidate.file,'adulterado');
  await assert.rejects(update.install(),/alterado/);
  assert.deepEqual(calls,['verificação','verificação']);
  await fs.writeFile(update.candidate.file,bytes);
  await update.install();
  assert.deepEqual(calls,['verificação','verificação','verificação','instalação']);
  await assert.rejects(update.install());
});
