import { state, bridge, $, base, icons, el, button, readable, size, notify } from './state.js';
const { optionsFor, label } = window.ConverterCatalog;
import { dialog } from './dialogs.js';

// Uma prévia nova invalida todas as respostas anteriores para o mesmo painel.
let centreTimer, centreVersion=0, centreKey;
export function resultView(){
  const box=$('result-view');
  const enabled=state.kind==='image' && state.files.length===1 && !state.listOnly;
  box.hidden=!enabled;
  const file=state.files[0];
  const key=enabled && JSON.stringify([file.path,state.values]);
  if(key===centreKey) return;
  centreKey=key;
  const version=++centreVersion;
  clearTimeout(centreTimer);
  box.replaceChildren();
  if(!enabled) return;
  const text=el('p','muted','Preparando o resultado…');
  box.append(text);
  centreTimer=setTimeout(async()=>{
    try{
      const options=optionsFor('image',state.values);
      const data=await bridge.compare({file:file.path,options});
      if(version!==centreVersion) return;
      const img=el('img');
      img.alt='Prévia do resultado';
      img.src=data.converted;
      text.textContent=label(options.targetFormat)+' · '+data.width+' × '+data.height+' · '+size(data.after)+
        (data.warning ? ' · '+data.warning : options.targetKB ? ' · Dentro da meta' : '');
      box.prepend(img);
    } catch(e){ if(version===centreVersion) text.textContent=readable(e); }
  },260);
}

async function compareImage(file) {
  if (!bridge || state.kind !== 'image') return;
  const wait=el('p','muted');
  const controls=el('div','compare-controls');
  const resultBox=el('div','comparison-result');
  dialog('Comparar imagem',el('p','filename',base(file.path)),controls,wait,resultBox);
  $('modal').classList.add('comparison');
  let version=0,timer;
  const values={...state.values};
  const refresh=()=>{
    const id=++version;
    clearTimeout(timer);
    wait.textContent='Calculando o resultado…';
    const live=()=>id===version && wait.isConnected && $('modal').open;
    timer=setTimeout(async()=>{
      if(!live()) return;
      try {
        const options=optionsFor('image',values);
        const result=await bridge.compare({file:file.path,options});
        if(!live()) return;
        const {renderOptions}=await import('./form.js');
        if(!live()) return;
        state.values={...values};
        renderOptions();
        wait.textContent=result.warning || '';
        draw(options,result);
      }catch(e){ if(live()) wait.textContent=readable(e)+' A exportação usa a última prévia válida.'; }
    },260);
  };
  for(const [key,title,max] of [['width','Largura (px)',16384],['quality','Qualidade (%)',100]]){
    if(key==='quality' && values.targetFormat==='png') continue;
    const field=el('input','control');
    field.type='number'; field.min=1;field.max=max;field.value=values[key];field.id='compare-'+key;
    field.placeholder='Original';
    field.oninput=()=>{values[key]=field.value;refresh();};
    controls.append(el('label','field',title,field));
  }
  refresh();
  function draw(options,result){
    const original = el('img');
    const converted = el('img','after');
    original.src = result.original;
    converted.src = result.converted;
    original.alt = 'Imagem original';
    converted.alt = 'Imagem convertida';
    const control = el('input');
    control.type = 'range';
    control.value = 50;
    control.setAttribute('aria-label','Posição da divisão entre original e resultado');
    const stage = el('div','split',original,converted,el('span','seam',icons('arrow-right-left')),control);
    control.oninput = () => stage.style.setProperty('--split',control.value + '%');
    const format = label(options.targetFormat);
    const change = (result.after / Math.max(result.before,1) - 1)*100;
    const delta = Math.abs(change) < 0.05 ? 'Mesmo tamanho' :
      Math.abs(change).toLocaleString('pt-BR',{maximumFractionDigits:1}) + (change < 0 ? '% menor' : '% maior');
    const summary = el('div','difference',el('div','',el('small','','Original'),el('strong','',size(result.before))),
      el('span',change < 0 ? 'completed' : '',delta),
      el('div','',el('small','',format+' · '+result.width+' × '+result.height),el('strong','',size(result.after))));
    const previous=resultBox.querySelector('input')?.value;
    if(previous){ control.value=previous;control.oninput(); }
    const done = button('Voltar aos ajustes','text-btn',() => $('modal').close(),'Voltar aos ajustes');
    const foot = el('div','comparison-footer',el('p','muted','Arraste a divisão ou use as setas do teclado.'),done);
    resultBox.replaceChildren(summary,stage,foot);
  }
}
$('modal').addEventListener('close', () => {
  if (!$('modal').open) $('modal-body').replaceChildren();
});

// Solicita no máximo duas miniaturas de cada vez, descartando as que saíram
// da tela antes de chegarem à frente da fila.
const waiting = new Set();
let loading = 0;
function loadPreviews() {
  while (loading < 2 && waiting.size) {
    const target = waiting.values().next().value;
    waiting.delete(target);
    if (!target.isConnected) continue;
    previews.unobserve(target);
    const file = target.file;
    loading++;
    if (!file.preview) file.preview = bridge.preview(file.path).catch(() => null);
    file.preview.then(data => {
      if (!data || !target.isConnected) return;
      const img = el('img');
      img.src = data.url;
      img.alt = '';
      target.firstChild.replaceWith(img);
      target.querySelector('small').append(` · ${data.width} × ${data.height}${data.animated ? ' · Animação' : ''}`);
    }).finally(() => { loading--; loadPreviews(); });
  }
}
const previews = new IntersectionObserver(entries => {
  for (const { isIntersecting, target } of entries) {
    if (isIntersecting) waiting.add(target);
    else waiting.delete(target);
  }
  loadPreviews();
}, { root: $('file-list') });

export { compareImage, previews, waiting };
