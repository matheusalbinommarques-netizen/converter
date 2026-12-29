'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {randomUUID}=require('node:crypto');
const {Readable}=require('node:stream');
const {waveform}=require('./clips');
const {probe,runFfmpeg}=require('./processRunner');
const {accepts}=require('../ui/catalog');

// Uma URL opaca por prévia. Não expõe file:// nem interpreta caminhos recebidos da janela.
module.exports=function mediaPreview({app,protocol},approved){
  protocol.registerSchemesAsPrivileged([{scheme:'uc-media',privileges:{stream:true,standard:true,secure:true,supportFetchAPI:true}}]);
  let active,dir;
  function cleanup(){
    active=null;
    if(dir) {
      try {fs.rmSync(dir,{recursive:true,force:true,maxRetries:2});} catch {}
      dir=null;
    }
  }
  app.on('will-quit',cleanup);
  app.whenReady().then(()=>protocol.handle('uc-media',async request=>{
    const item=active;
    if(!item || request.url!==item.url) return new Response(null,{status:404});
    const {size}=await fs.promises.stat(item.path);
    const range=request.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/);
    const start=range ? Number(range[1]):0;
    const end=Math.min(size-1,range?.[2]?Number(range[2]):size-1);
    if(start>end) return new Response(null,{status:416});
    const headers={'Content-Type':item.mime,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes','Cache-Control':'no-store'};
    if(range) headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
    const stream=fs.createReadStream(item.path,{start,end});
    return new Response(Readable.toWeb(stream),{status:range?206:200,headers});
  }));
  let generation=0;
  return async function preview({file,audio,proxy}){
    if(!approved.has(file) || !(accepts('video-convert',file)||accepts('audio-convert',file)))
      throw Error('Selecione uma mídia válida.');
    const version=++generation;
    const duration=Number((await probe(file)).format?.duration);
    if(!Number.isFinite(duration)||duration<=0) throw Error('Duração indisponível.');
    const wave=audio?await waveform(file):undefined;
    const mime=({'.mp4':'video/mp4','.webm':'video/webm','.mp3':'audio/mpeg','.wav':'audio/wav',
      '.flac':'audio/flac','.ogg':'audio/ogg','.m4a':'audio/mp4'})[path.extname(file).toLowerCase()];
    if(version!==generation) throw Error('Seleção alterada.');
    cleanup();
    const item={url:'uc-media://preview/'+randomUUID(),mime,path:file};
    if(!mime || proxy){
      const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'uc-player-'));
      try{
        item.path=path.join(tmp,audio?'audio.mp3':'video.webm');
        item.mime=audio?'audio/mpeg':'video/webm';
        const codecs=audio?['-vn','-c:a','libmp3lame']:['-vf',"scale='min(720,iw)':-2",'-c:v','libvpx-vp9','-deadline','realtime','-cpu-used','6','-c:a','libopus'];
        await runFfmpeg(['-i',file,...codecs,item.path],{duration});
        if(version!==generation) throw Error('Seleção alterada.');
        dir=tmp;
      }catch(e){await fs.promises.rm(tmp,{recursive:true,force:true,maxRetries:3});throw e;}
    }
    active=item;
    return {url:item.url,duration,wave,proxy:item.path!==file};
  };
};
