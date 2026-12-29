'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
sharp.cache({files:0});
const base = file => path.parse(file).name;
async function pair(image, meta, dir, stem) {
  const png=path.join(dir,stem+'.png');
  const json=path.join(dir,stem+'.json');
  await image.png().toFile(png);
  await fs.writeFile(json,JSON.stringify(meta,null,2));
  return [png,json];
}

async function gif(file, {outputDir,columns,framesOnly=false}) {
  const source=sharp(file,{animated:true,limitInputPixels:64000000});
  const {pages=1,width,height,pageHeight=height,delay=[],loop}=await source.metadata();
  const raw={width,height:pageHeight,channels:4};
  const data=await source.ensureAlpha().raw().toBuffer();
  const stride=width*pageHeight*4;
  const cols=Math.min(pages,columns || Math.ceil(Math.sqrt(pages)));
  const rows=Math.ceil(pages/cols);
  const frames=[], layers=[], files=[];
  const stem=base(file)+'_quadros';
  const dir=path.join(outputDir,stem);
  if(framesOnly) await fs.mkdir(dir);
  for(let i=0;i<pages;i++){
    const input=data.subarray(i*stride,(i+1)*stride);
    const left=i%cols*width,top=Math.floor(i/cols)*pageHeight;
    frames.push({index:i,x:left,y:top,width,height:pageHeight,durationMs:delay[i]??100});
    if(framesOnly){
      const target=path.join(dir,'quadro-'+String(i+1).padStart(4,'0')+'.png');
      await sharp(input,{raw}).png().toFile(target);
      files.push(target);
    } else layers.push({input,raw,left,top});
  }
  if(framesOnly) return files;
  const sheet=sharp({create:{width:width*cols,height:pageHeight*rows,channels:4,background:'#00000000'}});
  return pair(sheet.composite(layers),{columns:cols,rows,frameWidth:width,frameHeight:pageHeight,
    frameCount:pages,loop,frames},outputDir,base(file)+'_sheet');
}

async function sprite(file,trim,scale=1){
  const {data,info}=await sharp(file).autoOrient().ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const {width,height}=info;
  let x=0,y=0,r=width-1,b=height-1;
  if(trim){
    x=width;y=height;r=b=-1;
    for(let i=3;i<data.length;i+=4){
      if(!data[i]) continue;
      const pos=(i-3)/4,col=pos%width,row=Math.floor(pos/width);
      x=Math.min(x,col);y=Math.min(y,row);r=Math.max(r,col);b=Math.max(b,row);
    }
    if(r<0) x=y=r=b=0;
  }
  const w=(r-x+1)*scale,h=(b-y+1)*scale;
  if(w*h>64000000) throw Error('Reduza a escala para até 64 megapixels.');
  const image=sharp(data,{raw:{width,height,channels:4}})
    .extract({left:x,top:y,width:w/scale,height:h/scale})
    .resize(w,h,{kernel:'nearest'});
  return {image,w,h,trimmed:w!==width*scale || h!==height*scale,
    spriteSourceSize:{x:x*scale,y:y*scale,w,h},sourceSize:{w:width*scale,h:height*scale}};
}
async function pixel(file,{trim,scale=2,outputDir}){
  const {image,...meta}=await sprite(file,trim,scale);
  return pair(image,{...meta,scale,frameCount:1},outputDir,base(file)+'_pixel');
}

async function atlas(files,{spacing=2,trim=true,outputDir}){
  // Organiza em prateleiras por altura. A lista JSON mantém a ordem de seleção.
  const entries=[],names=new Set();
  let area=0;
  for(const file of files){
    const {image,...meta}=await sprite(file,trim);
    const {w,h}=meta;
    area+=(w+spacing)*(h+spacing);
    if(area>64000000) throw Error('O atlas excede 64 megapixels.');
    const stem=base(file);
    let filename=stem;
    for(let i=2;names.has(filename.toLowerCase());i++) filename=stem+'-'+i;
    names.add(filename.toLowerCase());
    entries.push({filename,...meta,input:await image.png().toBuffer()});
  }
  const limit=Math.max(Math.ceil(Math.sqrt(area)),...entries.map(e=>e.w));
  let x=0,y=0,row=0,width=0;
  const layers=[];
  for(const e of [...entries].sort((a,b)=>b.h-a.h)){
    if(x && x+e.w>limit){y+=row+spacing;x=row=0;}
    e.frame={x,y,w:e.w,h:e.h};
    layers.push({input:e.input,left:x,top:y});
    width=Math.max(width,x+e.w);row=Math.max(row,e.h);x+=e.w+spacing;
  }
  const height=y+row;
  if(width*height>64000000) throw Error('Separe o atlas em lotes menores.');
  const stem=base(files[0])+'_atlas';
  const frames=entries.map(({input,h,w,...frame})=>({...frame,rotated:false}));
  return pair(sharp({create:{width,height,channels:4,background:'#00000000'}}).composite(layers),
    {frameCount:frames.length,frames,meta:{image:stem+'.png',format:'RGBA8888',size:{w:width,h:height},scale:'1'}},outputDir,stem);
}
async function icons(file,{outputDir}){
  const dir=path.join(outputDir,base(file)+'_icones');
  await fs.mkdir(dir);
  const sizes=[16,24,32,48,64,128,256];
  const header=Buffer.alloc(6+16*sizes.length);
  header.writeUInt16LE(1,2);
  header.writeUInt16LE(sizes.length,4);
  const chunks=[header],files=[];
  let offset=header.length;
  for(const n of [...sizes,180,192,512]){
    const png=await sharp(file).autoOrient().resize(n,n,{fit:'contain',background:'#00000000'}).png().toBuffer();
    const dest=path.join(dir,'favicon-'+n+'x'+n+'.png');
    await fs.writeFile(dest,png);
    files.push(dest);
    if(!sizes.includes(n)) continue;
    const pos=6+16*sizes.indexOf(n);
    header[pos]=header[pos+1]=n%256;
    header.writeUInt16LE(1,pos+4);
    header.writeUInt16LE(32,pos+6);
    header.writeUInt32LE(png.length,pos+8);
    header.writeUInt32LE(offset,pos+12);
    offset+=png.length;
    chunks.push(png);
  }
  const ico=path.join(dir,'favicon.ico');
  await fs.writeFile(ico,Buffer.concat(chunks));
  return [ico,...files];
}

module.exports={gifSheet:gif,gifFrames:(file,opts)=>gif(file,{...opts,framesOnly:true}),pixel,atlas,icons};
