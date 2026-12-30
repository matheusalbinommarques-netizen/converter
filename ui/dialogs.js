import { state, bridge, readable, notify, $, icons, el, button, tile, clean } from './state.js';
const { categories, modes, label } = window.ConverterCatalog;
import { selectMode } from './form.js';
import { chooseFiles } from './selection.js';
import { setDark, compact } from './appearance.js';

function dialog(title, ...elements) {
  delete $('modal').dataset.taskId;
  $('modal').classList.remove('comparison');
  $('dialog-title').textContent = title;
  $('modal-body').replaceChildren(...elements);
  if (!$('modal').open) $('modal').showModal();
}
$('close').onclick = () => $('modal').close();
$('modal').onclick = event => {
  if (event.target !== $('modal')) return;
  const r = $('modal').getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)
    $('modal').close();
};
function toggle(title, checked, update) {
  const field = el('input');
  field.type = 'checkbox';
  field.checked = checked;
  field.onchange = () => update(field.checked);
  return el('label', 'toggle', title, field);
}
function parallelControl(){
  const select=el('select','control');
  select.id='parallel-limit';
  for(const n of [1,2,3,4]) select.add(new Option(n===1?'Uma por vez':n+' simultâneas',n));
  select.value=state.parallel;
  select.onchange=async()=>{
    try{state.parallel=await bridge.parallel(Number(select.value));}
    catch(e){select.value=state.parallel;notify(readable(e));}
  };
  return el('label','field','Processamento de imagens',select);
}
async function updatePanel(){
  const box=el('div','update-panel');
  dialog('Atualizações',box);
  async function refresh(action,enabled){
    box.replaceChildren(el('p','muted',action==='download'?'Baixando e verificando o instalador…':'Consultando…'));
    try{
      const status=await bridge.update({action,enabled});
      box.replaceChildren(el('strong','','Versão instalada · '+state.version),
        toggle('Buscar e baixar versões estáveis automaticamente',status.automatic,v=>refresh('auto',v)),
        el('p','muted','A consulta ao GitHub é opcional. O instalador precisa ter assinatura válida do mesmo editor. A instalação exige sua confirmação.'),
        el('p','muted',(status.version?'Versão '+status.version+' · ':'')+status.message),
        button('Verificar agora','text-btn',()=>refresh('check'),'Verificar agora'));
      if(status.deferred) box.append(el('small','muted','Consultas automáticas adiadas por até um dia.'));
      if(status.version){
        const caption=status.ready?'Instalar e fechar':'Baixar e verificar';
        box.append(el('div','profile-actions',
          button('Adiar um dia','text-btn',async()=>{await refresh('later');$('modal').close();},'Adiar um dia'),
          button(caption,'primary',()=>refresh(status.ready?'install':'download'),caption)));
      }
    }catch(e){box.replaceChildren(el('p','warning',readable(e)),button('Voltar','text-btn',()=>refresh('status'),'Voltar'));}
  }
  await refresh('status');
}
bridge?.onUpdate(status=>notify(status.message,updatePanel,'Atualizações'));
$('preferences').onclick = () => dialog('Preferências',
  el('h3', '', 'Aparência'),
  toggle('Tema escuro', document.documentElement.classList.contains('dark'), setDark),
  toggle('Menu compacto', document.documentElement.classList.contains('compact'), value => {
    compact(value);
    localStorage.setItem('compact', value);
  }),
  el('h3', '', 'Conversões'),
  parallelControl(),
  toggle('Mostrar conversões e favoritos no Explorer',state.explorer,async enabled=>{
    try{state.explorer=await bridge.explorer(enabled);}
    catch(e){$('modal').close();notify(readable(e));}
  }),
  el('p','muted','Mais imagens simultâneas usam mais memória. Os documentos e as composições aguardam as imagens anteriores.'),
  toggle('Lembrar ajustes de cada operação', state.remember, value => {
    state.remember = value;
    localStorage.setItem('remember', value);
  }),
  el('p', 'muted', 'Os ajustes são salvos ao converter. A fila ativa fica salva localmente para recuperação após uma interrupção. Os dados são apagados ao concluir.'),
  button('Atualizações','text-btn',updatePanel,'Atualizações'),
  el('h3', '', 'Arquivos existentes'),
  el('p', 'muted', 'Se o nome já estiver em uso, a cópia recebe um número, como foto (2).jpg.'),
  el('p', 'muted', 'Universal Converter · ' + state.version));
$('help').onclick = () => dialog('Ajuda e atalhos',
  el('p', 'muted', 'Selecione ou solte os arquivos na janela. Confira a operação e o destino antes de converter. Em Atividade, abra os detalhes para ver todas as saídas.'),
  ...[['Adicionar arquivos','Ctrl','O'],['Converter','Ctrl','Enter'],['Conversor','Ctrl','1'],['Atividade','Ctrl','2'],['Todas as ferramentas','Ctrl','K'],['Ajuda','F1']].map(([action,...keys]) =>
    el('div', 'hotkey', action, el('div', 'action-set', ...keys.map(k => el('kbd','',k))))),
  el('h3', '', 'Processamento local'),
  el('p', 'muted', 'Os arquivos são convertidos no computador. Ao sair, a lista de atividades é descartada. Os resultados continuam salvos nas pastas de saída.'));

function tools(group) {
  const related = { audio: ['video-mp3'], docs: ['image-pdf'], images: ['pdf-image','pptx-image','xlsx-image'], video: ['spritesheet-video','video-spritesheet'] };
  const search = el('input');
  search.placeholder = 'Buscar por formato ou conversão';
  search.setAttribute('aria-label', search.placeholder);
  const results = el('div', 'results');
  function filter() {
    results.replaceChildren();
    for (const [kind, mode] of Object.entries(modes)) {
      if (group && mode.group !== group && !related[group]?.includes(kind)) continue;
      const content = clean([mode.title, mode.output, ...mode.inputs].join(' '));
      if (!clean(search.value).split(/\s+/).every(word => content.includes(word))) continue;
      const current = kind === state.kind;
      const item = button(mode.title, 'tool', () => {
        $('modal').close();
        selectMode(kind);
      }, tile(group || mode.group), el('span', '', el('strong', '', mode.title),
        el('small', '', mode.inputs.map(label).join(', ') + ' → ' + mode.output)),
      icons(current ? 'check' : 'chevron-right'));
      if (current) item.setAttribute('aria-current', 'true');
      results.append(item);
    }
    if (!results.childElementCount) results.append(el('p','muted','Nenhuma conversão encontrada.'));
  }
  search.oninput = filter;
  search.onkeydown = e => { if (e.key === 'Enter') results.querySelector('button')?.click(); };
  filter();
  dialog(group ? categories[group][0] : 'Todas as conversões', el('div','search',icons('search'),search), results);
  search.focus();
}
for (const [key, [title, icon]] of Object.entries(categories)) {
  $('categories').append(button(title, key, () => tools(key), icons(icon), el('span','',title),icons('chevron-right')));
}
for (const [kind, from, to, desc, group, icon, props] of [
  ['image','Imagem','WebP','Otimizar para web','images','image',{targetFormat:'webp',quality:80}],
  ['video-mp3','Vídeo','MP3','Extrair áudio','audio','headphones',{bitrate:192}],
  ['image-pdf','Imagens','PDF','Unir em um arquivo','docs','file-text',{}],
  ['video-gif','Vídeo','GIF','Criar animação','video','film',{width:480,fps:12}],
]) {
  $('shortcuts').append(button(`${from} para ${to} · ${desc}`,'quick',async () => {
    if (await selectMode(kind, props) && !state.files.length) chooseFiles();
  },tile(group,icon),el('span','',el('strong','',from,icons('arrow-right'),to),el('small','',desc)),icons('arrow-up-right')));
}
$('all-modes').onclick = $('mode').onclick = () => tools();

export { dialog, toggle, tools };
