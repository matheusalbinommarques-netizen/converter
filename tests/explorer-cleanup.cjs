'use strict';
// Testa a macro NSIS sem instalar o aplicativo nem registrar um menu no Explorer.
const {execFileSync}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const assert=require('node:assert/strict');
const os=require('node:os');
const fs=require('node:fs');
const path=require('node:path');
const {keys,registry}=require('../infra/explorer');
const compiler=process.argv[2];
assert(compiler && path.isAbsolute(compiler) && path.basename(compiler).toLowerCase()==='makensis.exe',
  'Informe o caminho completo do makensis.exe.');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uc-nsis-menu-'));
const options={cwd:dir,windowsHide:true,stdio:'pipe',timeout:30000};
const reg=(...args)=>execFileSync(path.join(process.env.SystemRoot,'System32','reg.exe'),args,options);
const prefix='Software\\Classes\\SystemFileAssociations';
const root='Software\\UC-NSIS-Test-'+randomUUID();
const isolated=s=>s.replaceAll(prefix,root);
const macro=fs.readFileSync(path.join(__dirname,'../build/installer.nsh'),'utf8').trim().replace(/\r/g,'');
const expected=['!macro customUnInstall','  ${ifNot} ${isUpdated}',
  ...keys.map(k=>'    DeleteRegKey HKCU "'+k+'"'),'  ${endIf}','!macroend'].join('\n');
assert.equal(macro,expected);
const script=['Unicode true','RequestExecutionLevel user','SilentInstall silent','OutFile "test-menu.exe"',
  '!include "LogicLib.nsh"','!define isUpdated "1 = 2"',isolated(macro),
  'Section','!insertmacro customUnInstall','SectionEnd'].join('\r\n');
const data=isolated(registry(true,[],process.execPath));
assert(!data.includes(prefix) && !script.includes(prefix));
assert(keys.every(k=>isolated(k).startsWith(root+'\\.')));
const address='HKCU\\'+root;
try{
  fs.writeFileSync(path.join(dir,'test.nsi'),script);
  fs.writeFileSync(path.join(dir,'test.reg'),data,'utf16le');
  execFileSync(compiler,['/V2','test.nsi'],options);
  reg('import',path.join(dir,'test.reg'));
  try {
    for(const key of keys) reg('query','HKCU\\'+isolated(key));
    execFileSync(path.join(dir,'test-menu.exe'),[],options);
    for(const key of keys) assert.throws(()=>reg('query','HKCU\\'+isolated(key)));
    console.log('Limpeza NSIS verificada para '+keys.length+' extensões em uma chave isolada.');
  } finally { reg('delete',address,'/f'); }
} finally {
  if(path.dirname(dir)===path.resolve(os.tmpdir()) && path.basename(dir).startsWith('uc-nsis-menu-'))
    fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
