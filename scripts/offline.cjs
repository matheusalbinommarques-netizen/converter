'use strict';
const path=require('node:path');
const {collect}=require('./acquire.cjs');
const folder=path.resolve(process.argv[2]||'dist/componentes-offline');
collect(folder,undefined,console.log).then(()=>console.log('Pasta para preparação local:',folder))
  .catch(error=>{console.error(error.message);process.exitCode=1;});
