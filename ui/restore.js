import {state,bridge,$,base,el,button,readable,notify,changePage} from './state.js';
import {dialog} from './dialogs.js';
import {selectMode,updateDestination} from './form.js';
import {renderFiles,addFiles} from './selection.js';
const {modes}=window.ConverterCatalog;

export async function review(job,files){
  if (state.files.length) {
    const keep=await new Promise(resolve=>{
      const close=()=>resolve(false);
      $('modal').addEventListener('close',close,{once:true});
      dialog('Substituir a seleção?',el('p','','Os arquivos atuais sairão da seleção. Não serão excluídos.'),
        button('Substituir','primary',()=>{resolve(true);$('modal').close();},'Substituir'));
    });
    if(!keep) return false;
  }
  state.files=[];
  renderFiles();
  const {outputDir,plannedName,conflict,pageOrder,...values}=job.options;
  state.outputDir=outputDir || null;
  await selectMode(job.kind,values);
  updateDestination();
  await addFiles(files);
  if(pageOrder) notify('Confira novamente a ordem e o intervalo das páginas antes de converter.');
  return true;
}

export function recovery(jobs){
  state.recovery=jobs;
  $('restore').hidden=!jobs.length;
  if(!jobs.length) return;
  const pending=jobs.filter(j=>j.status==='pending');
  const running=jobs.filter(j=>j.status==='running');
  const content=el('div','recovery-list');
  const error=el('p','warning');
  const remaining=async (action,id)=>{
    try{
      if(content.inert) return;
      content.inert=true;
      const result=await bridge.recover({action,id});
      $('modal').close();
      const rest=action==='discard'?[]:action==='resume'?running:jobs.filter(j=>j.id!==id);
      state.recovery=rest;
      $('restore').hidden=!rest.length;
      if(action==='resume') changePage(true);
      if(action==='review') await review(result.job,result.files);
    }catch(e){error.textContent=readable(e);}
    finally{content.inert=false;}
  };
  if(pending.length) content.append(button('Retomar pendentes','primary',()=>remaining('resume'),'Retomar pendentes ('+pending.length+')'));
  for(const job of [...running,...pending]){
    const row=el('div','profile-row',el('div','details',
      el('strong','filename',base(job.inputPaths[0])+(job.inputPaths.length>1?' + '+(job.inputPaths.length-1):'')),
      el('small','',modes[job.kind].title+' · '+(job.status==='running'?'Interrompida':'Pendente')),
      el('small','',job.options.outputDir || 'Pasta padrão')),
      button('Revisar','text-btn',()=>remaining('review',job.id),'Revisar'));
    row.title=job.inputPaths.join('\n');
    content.append(row);
  }
  content.append(button('Descartar recuperação','text-btn',()=>remaining('discard'),'Descartar recuperação'));
  dialog('Recuperar fila',el('p','muted','A sessão anterior foi interrompida. Confira se há resultados salvos antes de reenviar as tarefas interrompidas. As concluídas ficaram fora da recuperação.'),content,error);
}
$('restore').onclick=()=>recovery(state.recovery);
