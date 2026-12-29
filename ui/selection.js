import { state, bridge, $, base, icons, el, button, smallButton, tile, plural, readable, size, notify, changePage } from './state.js';
const { modes, grouped, label, compatible, extension, extensions, accepts } = window.ConverterCatalog;
import { selectMode, sheetPreview } from './form.js';
import { updateReview } from './review.js';
import { tools,dialog,toggle } from './dialogs.js';
import { compareImage, previews, waiting } from './previews.js';

function desktopOnly() {
  notify('Abra o aplicativo Universal Converter para acessar os arquivos do computador.');
}
async function chooseFiles() {
  if (!bridge) return desktopOnly();
  if (state.choosing || state.sending) return;
  state.choosing = true;
  try {
    const files = await bridge.chooseFiles(state.explicit || state.files.length ? state.kind : null);
    if (files.length) await addFiles(files);
  } catch (e) { notify(readable(e)); }
  finally { state.choosing = false; }
}

async function addFiles(files, ignored) {
  if (state.sending || $('modal').open) return;
  const folders=files.filter(f=>f.directory);
  if(folders.length) return readFolders(folders.map(f=>f.path),files.filter(f=>!f.directory));
  const candidates = files.filter(f => f.size !== null && extensions.includes(extension(f.path)));
  if (!state.explicit && !state.files.length && candidates.length) {
    const valid = compatible(candidates.map(f => f.path));
    const kind = valid.includes(state.kind) ? state.kind : valid[0] || compatible([candidates[0].path])[0];
    if (kind !== state.kind) await selectMode(kind, null, false);
  }
  const paths = new Set(state.files.map(f => f.path.toLowerCase()));
  let rejected = 0;
  let duplicates = 0;
  for (const file of files) {
    if (file.size === null || !accepts(state.kind,file.path)) { rejected++; continue; }
    const key = file.path.toLowerCase();
    if (paths.has(key)) { duplicates++; continue; }
    paths.add(key);
    state.files.push({ ...file });
  }
  changePage(false);
  renderFiles();
  if(ignored!=null) return notify((files.length-rejected-duplicates)+' aceitos · '+duplicates+' repetidos · '+(rejected+ignored)+' ignorados');
  if (rejected) notify(`${plural(rejected)} fora da seleção. Aceitos neste modo: ${modes[state.kind].inputs.map(label).join(', ')}.`, () => tools(), 'Ver formatos');
  else if (duplicates) notify(`Já na seleção: ${plural(duplicates)}.`);
}
function readFolders(paths,extra){
  let recursive=true,loading=false,cancelled=false;
  const note=el('p','muted',paths.map(base).join(', '));
  const include=toggle('Incluir subpastas',true,v=>{recursive=v;});
  const cancel=button('Cancelar leitura','text-btn',()=>$('modal').close(),'Cancelar');
  const start=button('Ler pasta','primary',async()=>{
    start.disabled=loading=true;
    include.querySelector('input').disabled=true;
    note.textContent='Lendo arquivos…';
    const off=bridge.scanProgress(n=>{note.textContent=n+' arquivos encontrados…';});
    try{
      const result=await bridge.scanFolder({paths,recursive});
      if(!cancelled && note.isConnected && $('modal').open){
        loading=false;
        $('modal').close();
        await addFiles([...extra,...result.files],result.ignored);
      }
    }catch(e){ if(!cancelled) note.textContent=readable(e); }
    finally{off();loading=false;start.disabled=false;}
  },'Ler pasta');
  start.id='scan-start';cancel.id='scan-stop';
  dialog('Adicionar pasta',note,include,el('div','profile-actions',cancel,start));
  $('modal').addEventListener('close',()=>{cancelled=true;if(loading) bridge.cancelScan();},{once:true});
}
$('folder-pick').onclick=$('folder-add').onclick=async()=>{
  if(!bridge) return desktopOnly();
  try{
    const files=await bridge.chooseFolder();
    if(files.length) await addFiles(files);
  }catch(e){notify(readable(e));}
};
function move(i, j) {
  if (j < 0 || j >= state.files.length) return;
  [state.files[i], state.files[j]] = [state.files[j], state.files[i]];
  renderFiles();
  $('file-list').children[j].querySelector('button:not(:disabled)').focus();
}
function updateSelectionInfo() {
  const n = state.files.length;
  $('file-list').classList.toggle('can-compare', state.kind === 'image');
  $('convert-btn').disabled = !n || state.sending;
  $('convert-btn').querySelector('span').textContent = state.sending ? 'Enviando…' :
    !n ? 'Converter' : ['image-pdf','pdf-organize'].includes(state.kind) ? 'Criar PDF' :
    state.kind === 'spritesheet' ? 'Criar spritesheet' : 'Converter ' + plural(n);
  const type = state.values.targetFormat || state.values.imageFormat;
  const out = type ? label(type) : modes[state.kind].output;
  const info = state.kind === 'image-pdf' ? '1 PDF · ' + (n === 1 ? '1 página' : n + ' páginas') :
    state.kind==='pdf-organize' ? '1 PDF · intervalo na prévia' :
    state.kind==='atlas' ? '1 atlas · PNG + JSON' :
    state.kind==='gif-frames' ? 'Quadros em PNG' :
    grouped(state.kind) ? '1 spritesheet · ' + out :
    state.kind === 'video-spritesheet' ? out + ' por vídeo' :
    state.kind.endsWith('-image') ? out + ' por página' :
    plural(n) + ' ' + out;
  const width = Number(state.values.width);
  const scale = state.kind === 'image' && Number.isInteger(width) && width > 0 && width <= 16384
    ? ' · até ' + width + ' px de largura' : '';
  const total = size(state.files.reduce((sum,f) => sum + f.size,0));
  $('selection-info').replaceChildren(el('span','',info + scale), el('span','',total + ' de entrada'));
  sheetPreview.update();
  updateReview();
}
function renderFiles() {
  previews.disconnect();
  waiting.clear();
  const n = state.files.length;
  if(!n){
    for(const key of ['startSec','endSec']){
      if(!(key in state.values)) continue;
      state.values[key]='';
      const field=$('option-'+key);
      if(field) field.value='';
    }
  }
  $('selection').hidden = !n;
  $('select-files').hidden = !!n;
  $('quick').hidden = !!n;
  $('folder-pick').hidden=!!n;
  $('file-count').textContent = plural(n);
  const list = $('file-list');
  list.replaceChildren(...state.files.map((file,i) => {
    const title = base(file.path);
    const info = el('div','details',el('span','filename',title),el('small','',label(extension(title))+' · '+size(file.size)));
    info.title = file.path;
    const actions = el('div','tools');
    if (n > 1) {
      const up = smallButton('Mover para cima · ' + title,'arrow-up',() => move(i,i-1));
      const down = smallButton('Mover para baixo · ' + title,'arrow-down',() => move(i,i+1));
      up.disabled = i === 0;
      down.disabled = i === n-1;
      actions.append(up,down);
    }
    const remove = smallButton('Remover da seleção · ' + title, 'x', () => {
      state.files.splice(i,1);
      renderFiles();
      (list.children[Math.min(i,state.files.length-1)]?.querySelector('.remove') || $('select-files')).focus();
    });
    remove.classList.add('remove');
    actions.append(remove);
    const row = el('div','row',tile(modes[state.kind].group),info,actions);
    if (bridge && accepts('image',file.path)) {
      const compare = button('Comparar antes e depois · '+title,'text-btn compare',() => compareImage(file),
        icons('columns-2'),el('span','','Comparar'));
      row.insertBefore(compare,actions);
      if (accepts('spritesheet-video', file.path)) {
        const grid = button('Ver grade de ' + title,'text-btn see-grid',() => sheetPreview.show(file),
          icons('grid-2x2'), el('span','','Grade'));
        row.insertBefore(grid,actions);
      }
      row.file = file;
      previews.observe(row);
    }
    return row;
  }));
  updateSelectionInfo();
}
$('select-files').onclick = $('add').onclick = chooseFiles;
$('remove-all').onclick = () => { state.files = []; renderFiles(); $('select-files').focus(); };
let dragDepth = 0;
function resetDrop() { dragDepth = 0; $('drag').hidden = true; }
window.addEventListener('dragenter',e => {
  if (!e.dataTransfer?.types.includes('Files') || $('modal').open) return;
  dragDepth++;
  $('drag').hidden = false;
});
window.addEventListener('dragleave',() => { if (--dragDepth <= 0) resetDrop(); });
window.addEventListener('dragover',e => e.preventDefault());
window.addEventListener('drop',e => { e.preventDefault(); resetDrop(); });
window.addEventListener('blur',resetDrop);
bridge?.onFiles(files => addFiles(files).catch(e => notify(readable(e))));

export { addFiles, chooseFiles, desktopOnly, updateSelectionInfo, renderFiles };
