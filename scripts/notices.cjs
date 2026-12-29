'use strict';
// afterPack lê o pacote montado, incluindo dependências nativas específicas de Windows.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const asar = require('@electron/asar');
const engines = require('./engines.json');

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
    dependencies.push({name:pkg.name, version:pkg.version, license:pkg.license,
      source:'https://registry.npmjs.org/'+pkg.name+'/-/'+pkg.name.split('/').pop()+'-'+pkg.version+'.tgz',notices});
  }
  for (const name of ['versions.json','README.md']) copy(source('node_modules/@img/sharp-win32-x64/'+name),'libvips-'+name);
  for (const name of ['Lucide','Inter']) copy(source('ui/assets/'+name+'-LICENSE.txt'),name+'-LICENSE.txt');
  // O job de empacotamento pode montar a distribuição sem iniciar o Electron de desenvolvimento.
  copy(path.join(appOutDir,'LICENSE.electron.txt'),'electron-LICENSE.txt');
  copy(source('scripts/tessdata-LICENSE.txt'),'tessdata-LICENSE.txt');
  copy(source('docs/distribuicao.md'),'LEIA-ME.md');
  const assets = [
    ['Lucide','0.468.0','ISC / MIT','https://lucide.dev/','ui/icons.js'],
    ['Inter','identificada pelo SHA-256','OFL 1.1','https://rsms.me/inter/','ui/assets/inter.woff2'],
  ].map(([name,version,license,origin,file])=>({name,version,license,origin,file,
    sha256:createHash('sha256').update(read(file)).digest('hex')}));
  const inventory = {
    application:app.version,
    electron:{version:app.devDependencies.electron,license:'MIT',origin:'https://github.com/electron/electron',
      notices:['electron-LICENSE.txt','../../LICENSES.chromium.html']},
    engines, assets, dependencies,
  };
  fs.writeFileSync(path.join(dir,'inventory.json'),JSON.stringify(inventory,null,2));
  console.log('Inventário de terceiros gerado para', dependencies.length,'pacotes');
};
