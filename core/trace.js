'use strict';
const path=require('node:path');
const fs=require('node:fs/promises');
const sharp=require('sharp');

// Contornos orientados com o interior sempre à direita. Arestas internas não entram.
async function trace(file,{detail=256,threshold=160,invert=false}={}){
  const {data,info:{width:w,height:h}}=await sharp(file).autoOrient()
    .resize(detail,detail,{fit:'inside'}).flatten({background:invert?'black':'white'}).greyscale()
    .raw().toBuffer({resolveWithObject:true});
  const ink=(x,y)=>x>=0 && y>=0 && x<w && y<h && (invert?data[y*w+x]>=threshold:data[y*w+x]<threshold);
  const stride=w+1;
  const edges=new Map();
  const line=(a,b)=>{
    if(!edges.has(a)) edges.set(a,[]);
    edges.get(a).push(b);
  };
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    if(!ink(x,y)) continue;
    const a=y*stride+x;
    if(!ink(x,y-1)) line(a,a+1);
    if(!ink(x+1,y)) line(a+1,a+1+stride);
    if(!ink(x,y+1)) line(a+1+stride,a+stride);
    if(!ink(x-1,y)) line(a+stride,a);
  }
  const coords=i=>(i%stride)+' '+Math.floor(i/stride);
  const paths=[];
  for(const start of edges.keys()){
    while(edges.get(start).length){
      let current=start,prev,points='M'+coords(start);
      do{
        const next=edges.get(current).pop();
        if(prev!==undefined && next-current!==current-prev) points+='L'+coords(current);
        prev=current;current=next;
      }while(current!==start);
      paths.push(points+'Z');
    }
  }
  if(!paths.length) throw Error('Nenhum contorno encontrado. Ajuste o limiar ou inverta o contraste.');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'"><path fill="#171922" fill-rule="evenodd" d="'+paths.join('')+'"/></svg>';
}
async function exportSvg(file,options){
  const output=path.join(options.outputDir,path.parse(file).name+'_contornos.svg');
  await fs.writeFile(output,await trace(file,options));
  return output;
}
module.exports={trace,exportSvg};
