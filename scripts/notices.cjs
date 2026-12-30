'use strict';
// afterPack lê o pacote montado, incluindo dependências nativas específicas de Windows.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const asar = require('@electron/asar');
const engines = require('./engines.json');
const electron = require('./electron-sources.cjs');
const {targets,verify,digest,runtimeInventory}=require('./acquire.cjs');

module.exports = async function notices({appOutDir}) {
  const resources = path.join(appOutDir,'resources');
  const archive = path.join(resources,'app.asar');
  const dir = path.join(resources,'third-party');
  fs.mkdirSync(dir,{recursive:true});
  const app = require('../package.json');
  const source = name => path.resolve(__dirname,'..',name);
  const copy = (file,name) => fs.copyFileSync(file,path.join(dir,name));
  const packaged = asar.listPackage(archive).map(f => f.replaceAll('\\','/').replace(/^\/+/,''));
  const read = file => asar.extractFile(archive,path.normalize(file));
  fs.copyFileSync(source('LICENSE'),path.join(resources,'Universal-Converter-LICENSE.txt'));
  const online=JSON.parse(read('package.json')).acquireEngines===true;
  if(app.devDependencies.electron!==electron.version) throw Error('Revise os fontes e as DLLs da nova versão do Electron.');
  const native=targets(resources).native;
  const names=Object.keys(engines.native.files);
  if(online){
    // O Windows 10 e 11 já fornecem esse compilador via System32.
    fs.rmSync(path.join(appOutDir,'d3dcompiler_47.dll'),{force:true});
    // Remova apenas as cópias desempacotadas do build. A primeira execução repõe
    // exatamente os arquivos declarados no ASAR pelo pacote de origem do npm.
    for(const name of names){
      const file=path.join(native,name);
      await verify(file,engines.native.files[name]);
      fs.unlinkSync(file);
    }
    for(const name of ['lo','ffmpeg']){
      if(fs.existsSync(targets(resources)[name])) throw Error('Motor presente no pacote público: '+name);
    }
    const forbidden=fs.readdirSync(resources,{recursive:true}).filter(n=>/\.(exe|msi|node|dll|lib|otf|ttf|7z|tgz)$/i.test(n));
    if(forbidden.length) throw Error('Recurso não previsto: '+forbidden.join(', '));
    for(const name of packaged.filter(n=>/\.(exe|node|dll|msi|ttf|otf)$/i.test(n))){
      if(!names.includes(path.basename(name)) || !asar.statFile(archive,path.normalize(name)).unpacked)
        throw Error('Binário não previsto no ASAR: '+name);
    }
  }
  const dependencies = [];
  for (const file of packaged.filter(f => /^node_modules\/(?:.*\/node_modules\/)?(?:@[^/]+\/)?[^/]+\/package\.json$/.test(f))) {
    const pkg = JSON.parse(read(file));
    const prefix = file.slice(0,-'package.json'.length);
    const installed = source(prefix);
    const notices = [];
    for (const name of fs.readdirSync(installed).filter(n=>/^(licen[cs]e|notice|copying)(\.|$)/i.test(n))) {
      if (!fs.statSync(path.join(installed,name)).isFile()) continue;
      const dest = pkg.name.replace('/','-') + '-' + pkg.version + '-' + name;
      copy(path.join(installed,name),dest);
      notices.push(dest);
    }
    const integrity=require('../package-lock.json').packages[prefix.slice(0,-1)]?.integrity;
    if(!integrity || !notices.length || !pkg.license) throw Error('Aviso ou integridade ausente: '+pkg.name);
    dependencies.push({integrity,name:pkg.name, version:pkg.version, license:pkg.license,
      source:'https://registry.npmjs.org/'+pkg.name+'/-/'+pkg.name.split('/').pop()+'-'+pkg.version+'.tgz',notices});
  }
  for (const name of ['versions.json','README.md']) copy(source('node_modules/@img/sharp-win32-x64/'+name),'libvips-'+name);
  for (const name of ['Lucide','Inter']) copy(source('ui/assets/'+name+'-LICENSE.txt'),name+'-LICENSE.txt');
  // O job de empacotamento pode montar a distribuição sem iniciar o Electron de desenvolvimento.
  copy(path.join(appOutDir,'LICENSE.electron.txt'),'electron-LICENSE.txt');
  for (const file of ['GPL-3.0.txt','LGPL-3.0.txt','7-Zip-LICENSE.txt']) copy(source('scripts/'+file),file);
  copy(source('scripts/libvips-NOTICES.md'),'libvips-NOTICES.md');
  copy(source('scripts/engines.json'),'sources.json');
  copy(source('scripts/tessdata-LICENSE.txt'),'tessdata-LICENSE.txt');
  copy(source('docs/distribuicao.md'),'LEIA-ME.md');
  const assets = [
    ['Lucide','0.468.0','ISC / MIT','https://lucide.dev/','ui/icons.js'],
    ['Inter','4.001 (66647c0bb)','OFL-1.1','https://github.com/rsms/inter/tree/66647c0bb','ui/assets/inter.woff2'],
    ['Converter ICO',app.version,'ISC',app.homepage,'logo/converter.ico'],
    ['Converter SVG',app.version,'ISC',app.homepage,'logo/converter.svg'],
    ['Ilustração',app.version,'ISC',app.homepage,'ui/assets/files.svg'],
  ].map(([name,version,license,origin,file])=>({name,version,license,origin,file,
    sha256:createHash('sha256').update(read(file)).digest('hex')}));
  if(!online) fs.writeFileSync(path.join(dir,'installed.json'),JSON.stringify(await runtimeInventory(resources),null,2));
  if(online) for(const entry of electron.sources) electron.archive(entry,dir);
  const notices={};
  for(const name of fs.readdirSync(dir).filter(f=>f!=='inventory.json')){
    notices[name]=await digest(path.join(dir,name));
  }
  const inventory = {
    edition:online?'public':'local',notices,
    nativeVersions:require('../node_modules/@img/sharp-win32-x64/versions.json'),
    application:app.version,
    electron:await electron.runtime(appOutDir,online),
    engines, assets, dependencies,
  };
  fs.writeFileSync(path.join(dir,'inventory.json'),JSON.stringify(inventory,null,2));
  console.log('Inventário de terceiros gerado para', dependencies.length,'pacotes');
};
