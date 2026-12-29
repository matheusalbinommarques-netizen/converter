'use strict';
const path = require('node:path');
// Electron expõe o ASAR como diretório virtual em node:fs.
const fs = process.versions.electron ? require('original-fs') : require('node:fs');
const pkg = require('../package.json');

// Na máquina de validação, aponte para a instalação feita pelo NSIS.
module.exports = function bundleResources() {
  const flag = process.argv.indexOf('--installed');
  const folder = flag < 0 ? path.resolve(__dirname, '..', pkg.build.directories.output, 'win-unpacked')
    : process.argv[flag+1];
  if (!folder || !path.isAbsolute(folder)) throw new Error('Informe o caminho absoluto da instalação.');
  const resources = path.join(folder,'resources');
  for (const file of [path.join(folder,pkg.build.productName + '.exe'),path.join(resources,'app.asar')]) {
    if (!fs.statSync(file).isFile()) throw new Error('Instalação incompleta em ' + folder);
  }
  return resources;
};
