import {bridge,state,$,el,button,readable,changePage} from './state.js';
import {dialog} from './dialogs.js';
import {selectMode} from './form.js';
import {submit} from './activity.js';
const {optionsFor,accepts,label}=window.ConverterCatalog;
async function dashboard(){
  const error=el('p','warning');
  const rows=el('div','flow-rows');
  const watch=el('section','watch-state');
  const act=fn=>async()=>{
    try{error.textContent='';await fn();}
    catch(e){error.textContent=readable(e);}
  };
  const monitor=(action,id)=>act(async()=>{
    await bridge.monitor({action,id});
    await refresh();
  });
  async function refresh(){
    const current=await bridge.monitor({action:'status'});
    if(!current){
      watch.replaceChildren(el('p','muted','Monitorar aplica o fluxo a novas imagens na pasta escolhida enquanto o aplicativo estiver aberto. Não inclui subpastas. Escolha uma saída separada.'));
      $('automation').classList.remove('monitoring');
      return;
    }
    $('automation').classList.toggle('monitoring',!current.paused);
    watch.replaceChildren(el('strong','',current.flow.name+(current.paused?' · Pausado':' · Monitorando')),
      el('p','path',current.input+' → '+current.output),
      el('small','muted',current.count+' enviados à fila'),el('div','warning',current.error),
      el('div','clip-actions',
        button('Pausar ou retomar','text-btn',monitor('pause'),current.paused?'Retomar':'Pausar'),
        button('Parar monitoramento','text-btn',monitor('stop'),'Parar'),
        button('Inspecionar resultados','text-btn',()=>{$('modal').close();changePage(true);},'Ver atividade')));
  }
  const name=el('input','control');
  name.placeholder='Nome do fluxo';name.maxLength=64;
  name.setAttribute('aria-label','Nome do fluxo');
  name.id='flow-name';
  const save=button('Salvar fluxo','primary',act(async()=>{
    if(state.kind!=='image') throw Error('Escolha Converter imagem e defina a largura em Básico.');
    state.flows=await bridge.flows({action:'save',name:name.value,options:optionsFor('image',state.values),rename:state.rename});
    name.value='';draw();
  }),'Salvar fluxo');
  save.id='flow-save';
  function draw(){
    rows.replaceChildren(...state.flows.map(f=>{
      const run=button('Executar fluxo','text-btn',act(async()=>{
        if(!state.files.length || !state.files.every(x=>accepts('image',x.path))) throw Error('Adicione imagens ao conversor antes de executar.');
        $('modal').close();
        if(!await selectMode('image',f.options)) return;
        state.rename={...f.rename};
        for(const [key,v] of Object.entries(f.rename)){
          if($(key).type==='checkbox') $(key).checked=v;
          else $(key).value=v;
        }
        await submit(null,f.id);
      }),'Executar lote');
      const remove=button('Excluir fluxo','text-btn',act(async()=>{
        if(remove.textContent!=='Confirmar'){remove.textContent='Confirmar';return;}
        state.flows=await bridge.flows({action:'delete',id:f.id});draw();
      }),'Excluir');
      const pattern=f.rename.prefix+(f.rename.original?'{nome}':'')+f.rename.suffix+(f.rename.sequence?' 001':'');
      return el('div','flow-row',el('strong','',f.name),
        el('p','muted',f.options.width+' px → '+label(f.options.targetFormat)+' → '+pattern),
        el('div','clip-actions',run,button('Monitorar pasta','text-btn',monitor('start',f.id),'Monitorar pasta'),remove));
    }));
  }
  draw();
  dialog('Fluxos de imagens',el('p','muted','Em Converter imagem, defina a largura, o formato e o nome em Destino. Salve esses ajustes e execute o fluxo sobre a seleção atual.'),
    el('div','flow-save',name,save),error,rows,watch);
  await act(refresh)();
  const timer=setInterval(()=>watch.isConnected && $('modal').open ? act(refresh)():clearInterval(timer),3000);
}
$('automation').onclick=dashboard;
