'use strict';
// Configuração separada para que o electron-builder não concatene os recursos da Full.
const {build}=require('../package.json');
module.exports={
  ...build,
  extraMetadata:{acquireEngines:true},
  directories:{...build.directories,output:'dist/public'},
  extraResources:build.extraResources.filter(r=>r.from==='bin/win/gs' || r.to.startsWith('bin/win/ocr/')),
  nsis:{...build.nsis,packElevateHelper:false,allowElevation:false,perMachine:false,allowToChangeInstallationDirectory:false},
};
