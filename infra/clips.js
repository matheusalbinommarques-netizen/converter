'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {runFfmpeg,probe,checkpoint}=require('./processRunner');
const {withTemporaryDirectory}=require('./outputService');

async function clip(file,{startSec=0,endSec}){
  if(!startSec && endSec==null) return {args:[]};
  const length=Number((await probe(file)).format?.duration);
  const end=endSec??length;
  if(!Number.isFinite(length) || !Number.isFinite(startSec) || !Number.isFinite(end) ||
    startSec<0 || startSec>=end || end>length+.05) throw Error('Confira o intervalo e a duração da mídia.');
  const duration=Math.min(length,end)-startSec;
  if(duration<=0) throw Error('O início ultrapassa a duração.');
  return {args:['-ss',String(startSec),'-t',String(duration)],duration};
}
async function waveform(file){
  return withTemporaryDirectory(os.tmpdir(),async dir=>{
    const image=path.join(dir,'onda.png');
    await runFfmpeg(['-i',file,'-filter_complex',
      'aformat=channel_layouts=mono,aresample=8000,showwavespic=s=1280x200:colors=0x987aff:scale=sqrt',
      '-frames:v','1',image],{duration:null,stage:'Lendo onda'});
    return 'data:image/png;base64,'+(await fs.readFile(image)).toString('base64');
  });
}
async function hardware(args,out,duration,quality,run=runFfmpeg){
  const q=String(Math.max(1,Number(quality)));
  for(const [codec,parameters] of [
    ['h264_amf',['-rc','cqp','-qp_i',q,'-qp_p',q]],
    ['h264_nvenc',['-rc','constqp','-qp',q]],
    ['h264_qsv',['-global_quality',q]],
  ]){
    try{
      await run([...args,'-pix_fmt','yuv420p','-c:v',codec,...parameters,out],{duration,stage:'Codificando com '+codec});
      return codec;
    }catch(e){
      checkpoint();
      if(/ENOSPC|EACCES|permission denied|no space left/i.test(e.message)) throw e;
    }
  }
  return null;
}
module.exports={clip,waveform,hardware};
