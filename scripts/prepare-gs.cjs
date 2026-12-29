'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {collect,verify,extractGS}=require('./acquire.cjs');
const {ghostscript}=require('./engines.json');

async function prepareGS(){
  const root=path.resolve(__dirname,'..');
  const out=path.join(root,ghostscript.source);
  const names=Object.entries(ghostscript.files);
  try{
    for(const [file,hash] of names) await verify(path.join(out,file),hash);
    return;
  }catch(error){if(error.code!=='ENOENT') throw error;}
  const packages=await collect(path.join(root,'node_modules/.cache'),null,console.log,['extractor','ghostscript']);
  await fs.mkdir(out,{recursive:true});
  const tmp=await fs.mkdtemp(path.join(root,'build/runtime/prepare-gs-'));
  try{
    const stage=path.join(tmp,'bin');
    await extractGS(packages,tmp,stage);
    for(const [file] of names) await fs.copyFile(path.join(stage,file),path.join(out,file));
  }finally{await fs.rm(tmp,{recursive:true,force:true,maxRetries:4});}
}
if(require.main===module) prepareGS().catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports=prepareGS;
