const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {transcodeVideo}=require('../core/videoConversionService');
const ffmpeg=require('../infra/binaryPaths').resolveFfmpegPath();
const run=args=>execFileSync(ffmpeg,args,{encoding:'utf8',windowsHide:true,timeout:180000});
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uc-gpu-'));
  try{
    const file=path.join(dir,'entrada.mp4');
    run(['-v','error','-f','lavfi','-i','testsrc2=size=1280x720:rate=30:duration=30','-c:v','libx264','-preset','ultrafast','-crf','15',file]);
    for(const gpu of [false,true]){
      const start=performance.now();
      const dest=await transcodeVideo(file,{outputDir:dir,gpu,crf:23});
      const ms=Math.round(performance.now()-start);
      if(dest.warning) throw Error(dest.warning);
      const txt=run(['-v','error','-i',file,'-i',dest,'-lavfi','psnr=stats_file=-','-f','null','-']);
      const mse=txt.trim().split('\n').map(s=>Number(s.match(/mse_avg:([\d.]+)/)[1]));
      const psnr=10*Math.log10(255**2*mse.length/mse.reduce((a,b)=>a+b,0));
      console.log({gpu,ms,bytes:fs.statSync(dest).size,frames:mse.length,psnr:psnr.toFixed(2)});
    }
  }finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:4});}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
