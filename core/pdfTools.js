'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { BIN_ROOT } = require('../infra/binaryPaths');
const { withTemporaryDirectory } = require('../infra/outputService');
const { runProcess,checkpoint } = require('../infra/processRunner');
const { PDFDocument } = require('pdf-lib');

async function organize(files,{outputDir,pageOrder}){
  const out=await PDFDocument.create();
  const sources=[];
  let count=0;
  for(const file of files){
    const src=await PDFDocument.load(await fs.readFile(file));
    const start=count;
    count+=src.getPageCount();
    sources.push({src,start,end:count});
  }
  const order=pageOrder ?? Array.from({length:count},(_,i)=>i);
  if(!Array.isArray(order) || !order.length || new Set(order).size!==order.length ||
    !order.every(i=>Number.isSafeInteger(i) && i>=0 && i<count)) throw Error('Intervalo de páginas inválido.');
  // Uma cópia por documento para compartilhar recursos sem incorporar páginas excluídas.
  const pages=new Map();
  for(const {src,start,end} of sources){
    const indices=order.filter(i=>i>=start && i<end);
    if(!indices.length) continue;
    const copied=await out.copyPages(src,indices.map(i=>i-start));
    indices.forEach((i,j)=>pages.set(i,copied[j]));
  }
  for(const i of order) out.addPage(pages.get(i));
  const dest=path.join(outputDir,path.parse(files[0]).name+'_editado.pdf');
  await fs.writeFile(dest,await out.save(),{flag:'wx'});
  return dest;
}

async function compress(file,{outputDir,targetKB}){
  const dest=path.join(outputDir,path.parse(file).name+'_leve.pdf');
  const before=(await fs.stat(file)).size;
  const target=targetKB ? targetKB*1024 : 0;
  let smallest=before;
  await withTemporaryDirectory(outputDir,async dir=>{
    const env={...process.env,TMP:dir,TEMP:dir};
    for(const key of Object.keys(env)) if(/^GS_/i.test(key)) delete env[key];
    for(const preset of ['ebook','screen']){
      checkpoint();
      await runProcess(path.join(BIN_ROOT,'gs','gswin64c.exe'),['-q','-dSAFER','-dBATCH','-dNOPAUSE',
        '-dPDFSTOPONERROR','-sDEVICE=pdfwrite','-dPDFSETTINGS=/'+preset,'-dAutoRotatePages=/None',
        '-dDetectDuplicateImages=true','-sOutputFile=leve.pdf','-f',path.resolve(file)],
        {cwd:dir,env,stage:'Reduzindo imagens do PDF'});
      const result=path.join(dir,'leve.pdf');
      const bytes=(await fs.stat(result)).size;
      if(bytes && bytes<smallest){
        await fs.copyFile(result,dest);
        smallest=bytes;
      }
      if(!target || smallest<=target) break;
    }
  });
  if(smallest===before) await fs.copyFile(file,dest);
  const warning=target && smallest>target ? 'Não foi possível atingir a meta do PDF. Confira a qualidade antes do envio.'
    : smallest===before ? 'A compressão não reduziu o tamanho. A cópia mantém a qualidade original.' : null;
  return {file:dest,warning};
}

async function thumbnails(files){
  const {renderPages}=require('./pdfConversionService');
  const sharp=require('sharp');
  const pages=[];
  for(const [index,file] of files.entries()){
    await withTemporaryDirectory(os.tmpdir(),async dir=>{
      const images=await renderPages(file,dir,48);
      for(const [i,img] of images.entries()){
        const data=await sharp(img).flatten({background:'white'}).resize(130,170,{fit:'inside'}).jpeg().toBuffer();
        pages.push({file:index,page:i+1,index:pages.length,url:'data:image/jpeg;base64,'+data.toString('base64')});
      }
    });
  }
  return pages;
}
module.exports={organize,compress,thumbnails};
