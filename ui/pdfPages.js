import {state,bridge,$,base,el,button,smallButton,readable} from './state.js';
let key,revision=0;
export function pageView(){
  const box=$('pages-view');
  const enabled=state.kind==='pdf-organize' && state.files.length>0;
  box.hidden=!enabled || state.listOnly;
  const paths=state.files.map(f=>f.path);
  const next=enabled && JSON.stringify(paths);
  if(key===next){
    if(enabled && !state.pageOrder?.length) $('convert-btn').disabled=true;
    return;
  }
  key=next;
  const version=++revision;
  state.pageOrder=null;
  box.replaceChildren();
  if(!enabled) return;
  $('convert-btn').disabled=true;
  const status=el('p','muted','Preparando páginas…');
  box.append(status);
  bridge.pdfPages(paths).then(pages=>{
    if(version!==revision) return;
    let first=1,last=pages.length;
    const grid=el('div','page-grid');
    const range=el('div','page-range');
    function apply(){
      const ok=Number.isInteger(first) && Number.isInteger(last) && first>=1 && last>=first && last<=pages.length;
      state.pageOrder=ok ? pages.slice(first-1,last).map(p=>p.index) : [];
      $('convert-btn').disabled=!ok || state.sending;
      status.textContent=ok ? state.pageOrder.length+' de '+pages.length+' páginas' : 'Intervalo inválido';
      for(const [i,card] of Array.from(grid.children).entries()) card.classList.toggle('excluded',!state.pageOrder.includes(pages[i].index));
    }
    for(const [name,title] of [['from','De'],['to','Até']]){
      const input=el('input','control');
      input.type='number';input.min=1;input.max=pages.length;input.id='page-'+name;
      input.value=name==='from'?first:last;
      input.oninput=()=>{if(name==='from') first=input.valueAsNumber;else last=input.valueAsNumber;apply();};
      range.append(el('label','',title,input));
    }
    range.append(status);
    function move(from,to){
      if(!Number.isInteger(from) || from<0 || from>=pages.length || to<0 || to>=pages.length) return;
      pages.splice(to,0,...pages.splice(from,1));
      draw();
      grid.children[to].focus();
    }
    function draw(){
      grid.replaceChildren(...pages.map(({url,page,file},i)=>{
        const img=el('img');
        img.src=url;img.alt='Página '+page;img.draggable=false;
        const caption=base(paths[file])+' · '+page;
        const up=smallButton('Mover página para antes','arrow-up',()=>move(i,i-1));
        const down=smallButton('Mover página para depois','arrow-down',()=>move(i,i+1));
        up.disabled=i===0;down.disabled=i===pages.length-1;
        const card=el('div','page-card',img,el('small','filename',caption),el('div','line',up,el('strong','',String(i+1)),down));
        card.draggable=true;card.tabIndex=0;card.title=caption+' · Alt + ← ou → para mover';
        card.ondragstart=e=>e.dataTransfer.setData('application/x-uc-page',String(i));
        card.ondragover=e=>e.preventDefault();
        card.ondrop=e=>{
          e.preventDefault();
          const pos=e.dataTransfer.getData('application/x-uc-page');
          if(pos!=='') move(Number(pos),i);
        };
        card.onkeydown=e=>{
          if(e.altKey && ['ArrowLeft','ArrowRight'].includes(e.key)){
            e.preventDefault();move(i,i+(e.key==='ArrowLeft'?-1:1));
          }
        };
        return card;
      }));
      apply();
    }
    box.replaceChildren(range,grid);
    draw();
  }).catch(e=>{if(version===revision) status.textContent=readable(e);});
}
