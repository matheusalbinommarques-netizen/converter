'use strict';
const fs=require('node:fs/promises');
const {createReadStream}=require('node:fs');
const path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const {execFile,spawn}=require('node:child_process');
const {promisify}=require('node:util');
const releases='https://github.com/matheusalbinommarques-netizen/converter/releases';
function parseManifest(text,local){
  const version=/^version: (\d+\.\d+\.\d+)\r?$/m.exec(text)?.[1];
  if(!version || !/^\d+\.\d+\.\d+(-[\w.-]+)?$/.test(local)) throw Error('Manifesto de versão inválido.');
  const installed=local.split('-')[0].split('.').map(Number);
  const newer=version.split('.').map((n,i)=>Number(n)-installed[i]).find(n=>n!==0);
  if(newer<0 || (!newer && !local.includes('-'))) return null;
  const name='UniversalConverter-Setup-'+version+'-x64.exe';
  const hash=/^sha512: ([\w+/]{86}==)\r?$/m.exec(text)?.[1];
  if(!hash || !text.split(/\r?\n/).includes('path: '+name)) throw Error('Pacote de atualização inválido.');
  return {version,name,hash,url:releases+'/download/v'+version+'/'+name};
}
async function digest(file){
  const hash=createHash('sha512');
  for await(const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('base64');
}
async function verifyPublisher(file,version){
  if(process.platform!=='win32' || !process.versions.electron || process.defaultApp)
    throw Error('A instalação automática exige uma versão assinada para Windows.');
  const script=[
    '$ErrorActionPreference="Stop"',
    '$current=Get-AuthenticodeSignature -LiteralPath $env:UC_CURRENT',
    'if($current.Status -ne "Valid" -or !$current.SignerCertificate -or !$current.TimeStamperCertificate){exit 1}',
    'if(!$env:UC_NEXT){exit 0}',
    '$next=Get-AuthenticodeSignature -LiteralPath $env:UC_NEXT',
    'if($current.Status -ne "Valid" -or $next.Status -ne "Valid" -or !$next.TimeStamperCertificate -or !$current.SignerCertificate -or $next.SignerCertificate.Thumbprint -ne $current.SignerCertificate.Thumbprint){exit 1}',
    'if((Get-Item -LiteralPath $env:UC_NEXT).VersionInfo.FileVersion -ne $env:UC_VERSION){exit 2}',
  ].join(';');
  try{
    await promisify(execFile)(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
      ['-NoProfile','-NonInteractive','-Command',script],
      {windowsHide:true,timeout:60000,env:{...process.env,UC_CURRENT:process.execPath,UC_NEXT:file||'',UC_VERSION:version||''}});
  }catch{throw Error('Assinatura, editor ou versão não conferem. Instalação bloqueada.');}
}
async function get(url,timeout){
  const response=await fetch(url,{signal:AbortSignal.timeout(timeout)});
  if(!response.ok || !response.url.startsWith('https://')) throw Error('Não foi possível obter a versão estável.');
  return response;
}
function runInstaller(file){
  return new Promise((resolve,reject)=>{
    const proc=spawn(file,['--updated'],{detached:true,stdio:'ignore',windowsHide:true});
    proc.once('error',reject);
    proc.once('spawn',()=>{proc.unref();resolve();});
  });
}
class Updates{
  constructor({folder,local,busy,request=get,verify=verifyPublisher,launch=runInstaller}){
    Object.assign(this,{folder,local,busy,request,verify,launch});
    this.status={message:'Procure uma versão estável assinada.'};
  }
  async check(){
    if(this.locked || this.installing) return this.status;
    this.locked=true;
    try{
      const manifest=await this.request(releases+'/latest/download/latest.yml',12000);
      const candidate=parseManifest(await manifest.text(),this.local);
      if(candidate && this.status.ready && this.candidate?.hash===candidate.hash && this.candidate?.name===candidate.name)
        return this.status;
      this.candidate=candidate;
      this.status=candidate ? {version:candidate.version,message:'Nova versão estável disponível.'}
        : {message:'Nenhuma versão mais recente.'};
    }catch{
      this.candidate=null;
      this.status={message:'Sem acesso ao manifesto estável. Você pode continuar usando o aplicativo offline.'};
    }finally{this.locked=false;}
    return this.status;
  }
  async download(){
    const c=this.candidate;
    if(!c || this.locked || this.installing) throw Error('Confira a versão antes de baixar.');
    this.locked=true;
    const part=path.join(this.folder,randomUUID()+'.part.exe');
    try{
      if(this.verify===verifyPublisher) await verifyPublisher();
      await fs.mkdir(this.folder,{recursive:true});
      for(const name of await fs.readdir(this.folder)){
        if(/^[a-f0-9-]{36}\.part\.exe$/i.test(name)) await fs.rm(path.join(this.folder,name),{force:true});
      }
      const response=await this.request(c.url,600000);
      let total=0;
      const file=await fs.open(part,'wx');
      try{
        for await(const chunk of response.body){
          total+=chunk.byteLength;
          if(total>1500000000) throw Error('Pacote acima do limite.');
          await file.writeFile(chunk);
        }
      }finally{await file.close();}
      if(await digest(part)!==c.hash) throw Error('Download incompleto ou divergente.');
      await this.verify(part,c.version);
      c.file=path.join(this.folder,c.name);
      await fs.rename(part,c.file);
      this.status={version:c.version,ready:true,message:'Pacote verificado. Instale quando a fila estiver vazia.'};
      return this.status;
    }finally{this.locked=false;await fs.rm(part,{force:true});}
  }
  async install(){
    const c=this.candidate;
    if(this.locked || this.installing || !c?.file || !this.status.ready) throw Error('Verifique o pacote primeiro.');
    const wait='Conclua a fila e pare o monitoramento antes de atualizar.';
    if(this.busy()) throw Error(wait);
    this.locked=true;
    try{
      if(await digest(c.file)!==c.hash) throw Error('O instalador foi alterado.');
      await this.verify(c.file,c.version);
      if(this.busy()) throw Error(wait);
      this.installing=true;
      await this.launch(c.file);
    }catch(e){this.installing=false;throw e;}
    finally{this.locked=false;}
  }
}
module.exports={Updates,parseManifest,digest};
