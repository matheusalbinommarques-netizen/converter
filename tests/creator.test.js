const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const sharp=require('sharp');
const tools=require('../core/creatorTools');
function scratch(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'criacao-'));
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true,maxRetries:4}));
  return dir;
}
async function art(dir,name,w,h,color='red'){
  const file=path.join(dir,name+'.png');
  await sharp({create:{width:w,height:h,channels:4,background:'#00000000'}})
    .composite([{input:{create:{width:w-3,height:h-3,channels:4,background:color}},left:2,top:1}]).png().toFile(file);
  return file;
}
test('GIF com alfa e tempos diferentes preserva pixels, ordem e duração',async t=>{
  const outputDir=scratch(t);
  const data=Buffer.alloc(4*8*8*3);
  for(let i=0;i<3;i++) for(let j=0;j<63;j++){
    const offset=(i*64+j)*4;
    data[offset+i]=255;data[offset+3]=255;
  }
  const file=path.join(outputDir,'cores.gif');
  await sharp(data,{raw:{width:8,height:24,channels:4,pageHeight:8}}).gif({delay:[80,160,300],loop:2}).toFile(file);
  const [png,json]=await tools.gifSheet(file,{outputDir,columns:2});
  const meta=JSON.parse(fs.readFileSync(json));
  assert.deepEqual(meta.frames.map(f=>f.durationMs),[80,160,300]);
  const frames=await tools.gifFrames(file,{outputDir});
  for(const [i,frame] of frames.entries()){
    assert.equal(path.basename(frame),'quadro-000'+(i+1)+'.png');
    const bytes=await sharp(frame).ensureAlpha().raw().toBuffer();
    const {x:left,y:top}=meta.frames[i];
    const cell=await sharp(png).extract({left,top,width:8,height:8}).raw().toBuffer();
    assert.deepEqual(bytes,cell);
    assert.equal(bytes[i],255);
    assert.equal(bytes.at(-1),0);
  }
});
test('escala inteira, bordas transparentes, deslocamento e cores exatas',async t=>{
  const outputDir=scratch(t),file=await art(outputDir,'arte',9,8);
  const [png,json]=await tools.pixel(file,{outputDir,scale:3,trim:true});
  const data=JSON.parse(fs.readFileSync(json));
  assert.deepEqual(data.spriteSourceSize,{x:6,y:3,w:18,h:15});
  const pixels=await sharp(png).raw().toBuffer();
  for(let i=0;i<pixels.length;i+=4) assert.deepEqual([...pixels.subarray(i,i+4)],[255,0,0,255]);
});
test('Phaser 3 importa o atlas gerado, com nomes, recortes, espaçamento e dimensões originais',async t=>{
  const outputDir=scratch(t);
  const files=[await art(outputDir,'um',10,22),await art(outputDir,'dois',17,11,'blue')];
  const [png,json]=await tools.atlas(files,{outputDir,spacing:4});
  const data=JSON.parse(fs.readFileSync(json));
  const Texture=require('phaser/src/textures/Texture');
  const parse=require('phaser/src/textures/parsers/JSONArray');
  const texture=new Texture({},'piloto',[]);
  const {info,data:pixels}=await sharp(png).raw().toBuffer({resolveWithObject:true});
  texture.source.push({width:info.width,height:info.height,image:pixels});
  parse(texture,0,data);
  const a=texture.get('um'),b=texture.get('dois');
  assert.deepEqual([a.cutWidth,a.cutHeight,a.realWidth,a.realHeight,a.x,a.y],[7,19,10,22,2,1]);
  assert.deepEqual([b.realWidth,b.realHeight,b.x,b.y],[17,11,2,1]);
  assert(b.cutX>=a.cutX+a.cutWidth+4 || b.cutY>=a.cutY+a.cutHeight+4);
  assert.equal(pixels[4*(b.cutY*info.width+b.cutX)+2],255);
});
test('ICO de sete resoluções e dez favicons têm os tamanhos corretos e preservam alfa',async t=>{
  const outputDir=scratch(t);
  const [ico,...files]=await tools.icons(await art(outputDir,'marca',20,10),{outputDir});
  const raw=fs.readFileSync(ico);
  assert.equal(raw.readUInt16LE(2),1);
  assert.equal(raw.readUInt16LE(4),7);
  assert.equal(files.length,10);
  for(const [i,file] of files.entries()){
    const size=[16,24,32,48,64,128,256,180,192,512][i];
    assert.equal(path.basename(file),'favicon-'+size+'x'+size+'.png');
    const {info,data}=await sharp(file).raw().toBuffer({resolveWithObject:true});
    assert.deepEqual([info.width,info.height,info.channels,data[3]],[size,size,4,0]);
    if(i<7){
      const offset=raw.readUInt32LE(18+i*16);
      assert.equal(raw[6+i*16] || 256,size);
      assert.deepEqual(raw.subarray(offset,offset+raw.readUInt32LE(14+i*16)),fs.readFileSync(file));
    }
  }
});
test('vetorização produz caminhos editáveis e mantém a área vazia interna',async t=>{
  const outputDir=scratch(t),file=path.join(outputDir,'anel.png');
  await sharp(Buffer.from('<svg width="100" height="100"><circle fill="black" cx="50" cy="50" r="40"/><circle fill="white" cx="50" cy="50" r="15"/></svg>')).png().toFile(file);
  const {trace}=require('../core/trace');
  const svg=await trace(file,{detail:100});
  assert.match(svg,/<path/);
  assert.doesNotMatch(svg,/image|base64/);
  assert.notEqual(svg,await trace(file,{detail:32}));
  const pix=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  assert.equal(pix[4*5050+3],0);
  assert.equal(pix[4*5025+3],255);
});
