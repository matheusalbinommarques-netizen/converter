'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {digest}=require('./acquire.cjs');
const version='45.8.2';
const chromium='156.0.8078.159';
const sources=[
  {file:'ffmpeg-chromium.tar.gz',url:'https://chromium.googlesource.com/chromium/third_party/ffmpeg.git',
    commit:'9db86ce5b5b454dfc96c435f9f0723012980c37f',paths:[]},
  {file:'electron-ffmpeg.tar.gz',url:'https://github.com/electron/electron.git',
    commit:'829b69e8cb3579771a0412e5ba35f46aabc55de8',paths:['LICENSE','DEPS','patches/ffmpeg','build','BUILD.gn','buildflags']},
];
const origin='https://github.com/electron/electron/tree/v'+version;
const components={
  'electron_wer.dll':['MIT',origin],
  'ffmpeg.dll':['LGPL-2.1-or-later e avisos de CREDITS.chromium',sources[0].url],
  'dxcompiler.dll':['LLVM/NCSA e avisos DirectX-Shader-Compiler','https://github.com/microsoft/DirectXShaderCompiler'],
  'vk_swiftshader.dll':['Apache-2.0','https://swiftshader.googlesource.com/SwiftShader/+/1e80438d2b93ef36a7c05f8d2b81233bac0e3d16'],
  'vulkan-1.dll':['Apache-2.0 e avisos Vulkan Loader Components','https://github.com/KhronosGroup/Vulkan-Loader/tree/3270cf8a1349306f0ddee1b500ee2b0d552e1c82'],
  'd3dcompiler_47.dll':['Microsoft Windows SDK, somente Full local','https://developer.microsoft.com/windows/downloads/windows-sdk/'],
};
function archive({file,url,commit,paths},target){
  const cache=path.resolve(__dirname,'../node_modules/.cache/uc-sources',commit);
  const git=(...args)=>execFileSync('git',['-C',cache,...args],{encoding:'utf8',timeout:300000,windowsHide:true}).trim();
  fs.mkdirSync(cache,{recursive:true});
  if(!fs.existsSync(path.join(cache,'HEAD'))) git('init','--quiet','--bare');
  if(!fs.existsSync(path.join(cache,'FETCH_HEAD')) || !fs.readFileSync(path.join(cache,'FETCH_HEAD'),'utf8').startsWith(commit+'\t'))
    git('fetch','--quiet','--no-tags','--depth=1',url,commit);
  if(git('rev-parse','FETCH_HEAD^{commit}')!==commit) throw Error('Revisão de fonte divergente: '+file);
  git('archive','--format=tar.gz','--output='+path.join(target,file),commit,'--',...paths);
}
async function runtime(folder,isPublic){
  const dlls={};
  for(const name of fs.readdirSync(folder).filter(n=>/\.dll$/i.test(n)).sort()){
    if(!components[name] || (isPublic && name==='d3dcompiler_47.dll')) throw Error('DLL sem revisão: '+name);
    const [license,source]=components[name];
    dlls[name]={license,source,sha256:await digest(path.join(folder,name))};
  }
  for(const name of Object.keys(components)){
    if(!dlls[name] && name!=='d3dcompiler_47.dll') throw Error('DLL ausente: '+name);
  }
  return {version,chromium,node:'24.24.0',origin,license:'MIT',sources,dlls,
    notices:['electron-LICENSE.txt','../../LICENSES.chromium.html'],
    chromiumNoticesSha256:await digest(path.join(folder,'LICENSES.chromium.html'))};
}
module.exports={version,sources,archive,runtime};
