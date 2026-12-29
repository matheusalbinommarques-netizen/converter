import {mediaView} from './media.js';
import {state,bridge,$,base,el,button,readable,notify} from './state.js';
import {resultView} from './previews.js';
import {pageView} from './pdfPages.js';
const {optionsFor,grouped}=window.ConverterCatalog;
let timer,revision=0;
function planNames(){
  const id=++revision;
  clearTimeout(timer);
  const review=$('name-review');
  review.replaceChildren();
  if(!state.files.length) return;
  timer=setTimeout(async()=>{
    try{
      const plans=await bridge.plan({kind:state.kind,options:optionsFor(state.kind,state.values),
        rename:state.rename,filePaths:state.files.map(f=>f.path),outputDir:state.outputDir});
      if(id!==revision) return;
      const dir=$('destination').title;
      const lines=[];
      for(const [index,row] of Array.from($('file-list').children).entries()){
        const plan=plans[grouped(state.kind)?0:index];
        const warning=plan.collision ? (plan.conflict==='fail'?'Nome ocupado · ':'Colisão · '):'';
        const text=warning+plan.display;
        let label=row.querySelector('.output-name');
        if(!label){label=el('small','output-name');row.querySelector('.details').append(label);}
        label.classList.toggle('warning',!!plan.collision);
        label.textContent='→ '+text+' · '+$('folder-name').textContent;
        label.title=dir+' / '+text;
        if(!grouped(state.kind) || !index) lines.push(el('div',warning?'warning':'',text));
      }
      review.replaceChildren(el('strong','','Saídas previstas'),...lines);
    }catch(e){if(id===revision) review.replaceChildren(el('p','warning',readable(e)));}
  },170);
}
for(const key of ['prefix','suffix','original','sequence','conflict']){
  const input=$(key);
  input.oninput=()=>{state.rename[key]=input.type==='checkbox'?input.checked:input.value;planNames();};
}
document.addEventListener('plan-change',planNames);
$('view-toggle').onclick=()=>{state.listOnly=!state.listOnly;updateReview();};
export function updateReview(){
  const pages=state.kind==='pdf-organize';
  const media=mediaView();
  const available=pages || (state.files.length===1 && ['video-convert','video-gif','video-mp3','audio-convert','trace'].includes(state.kind)) || (state.kind==='image' && state.files.length===1);
  $('view-toggle').hidden=!available;
  $('view-toggle').textContent=state.listOnly ? 'Prévia':'Lista';
  $('file-list').classList.toggle('with-preview',available && !state.listOnly);
  resultView();
  pageView();
  planNames();
}
