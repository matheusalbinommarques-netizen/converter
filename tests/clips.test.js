const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {resolveFfmpegPath,resolveFfprobePath}=require('../infra/binaryPaths');
const {transcodeVideo,convertAudioFormat,extractAudioAsMp3}=require('../core/videoConversionService');
const {videoToGif}=require('../core/gifConversionService');
const {optionsFor}=require('../ui/catalog');
const {hardware}=require('../infra/clips');
const run=(exe,args)=>execFileSync(exe,args,{encoding:'utf8',windowsHide:true,timeout:60000});
const inspect=input=>JSON.parse(run(resolveFfprobePath(),['-v','error','-of','json','-show_format','-show_streams',input]));
test('intervalos de vídeo, GIF e áudio respeitam início, duração e sincronismo',async t=>{
  const outputDir=fs.mkdtempSync(path.join(os.tmpdir(),'uc-trim-'));
  t.after(()=>fs.rmSync(outputDir,{recursive:true,force:true,maxRetries:4}));
  const src=path.join(outputDir,'teste.mp4'),wave=path.join(outputDir,'teste.wav');
  run(resolveFfmpegPath(),['-v','error','-f','lavfi','-i','color=red:s=320x180:r=30:d=3,drawbox=t=fill:color=blue:enable=gte(t\\,1)',
    '-f','lavfi','-i','sine=duration=3','-c:v','libx264','-c:a','aac',src,'-map','1:a',wave]);
  const options={startSec:1.25,endSec:2.45,outputDir};
  assert.throws(()=>optionsFor('video-gif',{startSec:2,endSec:1}),/fim/);
  await assert.rejects(transcodeVideo(src,{...options,endSec:9}),/intervalo/);
  const video=await transcodeVideo(src,options);
  const info=inspect(video);
  assert(Math.abs(info.format.duration-1.2)<.06);
  assert.equal(info.streams.length,2);
  assert(Math.abs(info.streams[0].start_time-info.streams[1].start_time)<.06);
  assert(Math.abs(info.streams[0].duration-info.streams[1].duration)<.06);
  const gif=await videoToGif(src,{...options,fps:10});
  // O FFprobe 4 do npm omite a duração de GIFs. Leia os tempos gravados em cada quadro.
  const sharp=require('sharp');
  const bytes=fs.readFileSync(gif);
  const {pages,delay}=await sharp(bytes,{animated:true}).metadata();
  assert.equal(delay.length,pages);
  const durationMs=delay.reduce((sum,ms)=>sum+ms,0);
  assert(Math.abs(durationMs-1200)<120,'Duração do GIF em ms: '+durationMs);
  const pixel=await sharp(bytes).resize(1,1).raw().toBuffer();
  assert(pixel[2]>220 && pixel[0]<20,JSON.stringify([...pixel.slice(0,12)]));
  const audio=await extractAudioAsMp3(src,options);
  assert(Math.abs(inspect(audio).format.duration-1.2)<.12);
  for(const [targetFormat,tolerance] of Object.entries({wav:.01,flac:.01,mp3:.12,ogg:.12,m4a:.12,aac:.15})){
    const dest=await convertAudioFormat(wave,{...options,targetFormat});
    const duration=Number(inspect(dest).format.duration);
    assert(Math.abs(duration-1.2)<=tolerance,targetFormat+' '+duration);
  }
});
test('falha de todos os encoders de hardware retorna ao software',async()=>{
  const seen=[];
  const codec=await hardware([], 'out.mp4',1,23,async args=>{seen.push(args[3]);throw Error('indisponível');});
  assert.deepEqual(seen,['h264_amf','h264_nvenc','h264_qsv']);
  assert.equal(codec,null);
});
