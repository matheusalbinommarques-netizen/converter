'use strict';
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {withTemporaryDirectory}=require('./outputService');
const {extensions,modes,accepts}=require('../ui/catalog');

const root='Software\\Classes\\SystemFileAssociations';
const key=ext=>root+'\\.'+ext+'\\shell\\UniversalConverter';
const keys=extensions.map(key);
function actions(ext,profiles){
  const defaults=Object.entries(modes).filter(([,mode])=>mode.inputs.includes(ext))
    .map(([kind,mode])=>({id:kind,title:mode.title}));
  const custom=profiles.filter(p=>p.pinned && /^[\da-f-]{36}$/i.test(p.id) && accepts(p.kind,'file.'+ext))
    .map(p=>({id:'profile-'+p.id,title:'★ '+p.name}));
  return [...custom,...defaults];
}
function registry(enabled,profiles,exe,appDir){
  const quote=value=>'"'+value.replace(/[\x00-\x1f]/g,' ').replaceAll('\\','\\\\').replaceAll('"','\\"')+'"';
  const lines=['Windows Registry Editor Version 5.00',''];
  const command='"'+exe+'"'+(appDir?' "'+appDir+'"':'');
  for(const ext of extensions){
    const address='HKEY_CURRENT_USER\\'+key(ext);
    lines.push('[-'+address+']','');
    if(!enabled) continue;
    lines.push('['+address+']','"MUIVerb"="Universal Converter"','"SubCommands"=""',
      '"Icon"='+quote(exe),'"MultiSelectModel"="Player"','');
    for(const {title,id} of actions(ext,profiles)){
      const verb=address+'\\shell\\UC-'+id;
      lines.push('['+verb+']','"MUIVerb"='+quote(title.replaceAll('&','&&')),'"MultiSelectModel"="Player"',
        '','['+verb+'\\command]','@='+quote(command+' --uc-open '+id+' "%1"'),'');
    }
  }
  return '\ufeff'+lines.join('\r\n');
}
async function integrate(enabled,profiles,appDir){
  if(process.platform!=='win32') throw Error('Integração disponível no Windows.');
  const body=registry(enabled,profiles,process.execPath,appDir);
  await withTemporaryDirectory(os.tmpdir(),async folder=>{
    const file=path.join(folder,'UniversalConverter.reg');
    await fs.writeFile(file,body,'utf16le');
    await promisify(execFile)(path.join(process.env.SystemRoot,'System32','reg.exe'),['import',file],{windowsHide:true});
  });
}
function parse(args,profiles){
  const i=args.indexOf('--uc-open');
  if(i<0) return;
  const id=args[i+1];
  const profile=profiles.find(p=>p.pinned && 'profile-'+p.id===id);
  const kind=profile?.kind || id;
  if(!Object.hasOwn(modes,kind)) return;
  const paths=args.slice(i+2).filter(file=>path.isAbsolute(file)&&accepts(kind,file));
  if(paths.length) return {kind,options:profile?.options || {},paths};
}
module.exports={actions,keys,registry,integrate,parse};
