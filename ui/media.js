import {state,bridge,$,el,button,readable} from './state.js';
const {optionsFor}=window.ConverterCatalog;
let last,version=0,traceTimer,player,sync=()=>{};
const seconds=t=>Number(t.toFixed(3));
function setTime(key,t){
  state.values[key]=seconds(t);
  const field=$('option-'+key);
  if(field){field.value=state.values[key];field.dispatchEvent(new Event('input'));}
  sync();
}
export function mediaView(){
  const video=['video-convert','video-gif'].includes(state.kind);
  const audio=['video-mp3','audio-convert'].includes(state.kind);
  const trace=state.kind==='trace';
  const enabled=(trace||video||audio) && state.files.length===1 && !state.listOnly;
  const file=state.files[0]?.path;
  const key=enabled && JSON.stringify([state.kind,file,trace && state.values]);
  if(key===last){sync();return enabled;}
  last=key;
  const revision=++version;
  const live=()=>version===revision;
  clearTimeout(traceTimer);
  player?.pause();player=null;sync=()=>{};
  $('media-view').hidden=!enabled || trace;
  $('trace-view').hidden=!enabled || !trace;
  for(const id of ['media-view','trace-view']) $(id).replaceChildren();
  if(!enabled) return false;
  const box=$(trace?'trace-view':'media-view');
  const status=el('p','muted','Preparando prévia…');
  box.append(status);
  if(trace){
    traceTimer=setTimeout(async()=>{
      try {
        const url=await bridge.tracePreview({file,options:optionsFor('trace',state.values)});
        if(!live()) return;
        const img=el('img');img.src=url;img.alt='Contornos vetoriais';
        box.prepend(img);
        status.textContent='SVG editável · detalhe de '+state.values.detail+' px';
      }catch(e){if(live()) status.textContent=readable(e);}
    },220);
    return true;
  }
  async function open(proxy=false){
    try{
      const data=await bridge.mediaPreview({file,audio,proxy});
      if(!live()) return;
      const p=player=el(audio?'audio':'video');
      p.controls=true;
      p.preload='auto';
      p.onerror=()=>{
        if(!live()) return;
        if(!data.proxy){
          status.textContent='Criando cópia compatível para reprodução…';
          open(true);
        } else status.textContent='Não foi possível reproduzir a mídia.';
      };
      p.src=data.url;
      const duration=data.duration;
      const start=()=>Number(state.values.startSec || 0);
      const end=()=>Number(state.values.endSec || duration);
      const timeline=el('div','clip-track');
      const span=el('div','clip-range'),cursor=el('div','clip-position');
      timeline.append(span,cursor);
      if(data.wave){
        const wave=el('img');
        wave.src=data.wave;wave.alt='Forma de onda';
        timeline.prepend(wave);
      }
      const at=e=>Math.min(duration,Math.max(0,(e.clientX-timeline.getBoundingClientRect().left)/timeline.clientWidth*duration));
      let anchor;
      timeline.onpointerdown=e=>{anchor=at(e);timeline.setPointerCapture(e.pointerId);p.currentTime=anchor;};
      timeline.onpointerup=e=>{
        const t=at(e);
        if(anchor!=null && Math.abs(t-anchor)>.03){
          setTime('startSec',Math.min(t,anchor));
          setTime('endSec',Math.max(t,anchor));
          p.currentTime=start();
        }
        anchor=null;
      };
      let selection=false,raf;
      function tick(){
        if(!live()) return;
        cursor.style.left=p.currentTime/duration*100+'%';
        if(selection && p.currentTime>=end()){
          p.pause();p.currentTime=end();selection=false;
        }
        if(!p.paused) raf=requestAnimationFrame(tick);
      }
      p.onpause=()=>{cancelAnimationFrame(raf);selection=false;};
      p.onplay=()=>{cancelAnimationFrame(raf);tick();};
      p.onseeked=()=>{cursor.style.left=p.currentTime/duration*100+'%';};
      const actions=el('div','clip-actions',
        button('Marcar início','text-btn',()=>setTime('startSec',p.currentTime),'Marcar início'),
        button('Marcar fim','text-btn',()=>setTime('endSec',p.currentTime),'Marcar fim'),
        button('Reproduzir trecho','text-btn',async()=>{
          if(start()>=end() || end()>duration+.05) return;
          p.currentTime=start();
          selection=true;
          try{await p.play();}catch(e){status.textContent=readable(e);}
        },'Reproduzir trecho'));
      sync=()=>{
        const valid=start()>=0 && start()<end() && end()<=duration+.05;
        span.style.left=start()/duration*100+'%';
        span.style.width=Math.max(0,(end()-start())/duration*100)+'%';
        status.textContent=valid ? seconds(start())+' s → '+seconds(end())+' s · '+seconds(end()-start())+' s selecionados' :
          'Ajuste o intervalo dentro de '+seconds(duration)+' s.';
        if(!valid) $('convert-btn').disabled=true;
        actions.lastChild.disabled=!valid;
      };
      box.replaceChildren(p,timeline,actions,status);
      sync();
    } catch(e){if(live()) status.textContent=readable(e);}
  }
  open();
  return true;
}
document.addEventListener('page-change',()=>player?.pause());
