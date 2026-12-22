'use strict';

const { categories, modes, defaults, grouped, optionsFor, visible, label, compatible,
  extension, extensions, accepts } = window.ConverterCatalog;
const bridge = window.api;
const $ = id => document.getElementById(id);
const base = path => path.split(/[\\/]/).pop();
const icons = name => {
  const holder = document.createElement('template');
  holder.innerHTML = window.icon(name);
  return holder.content.firstChild;
};
function el(tag, cls, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...children);
  return node;
}

function button(title, cls, action, ...children) {
  const node = el('button', cls, ...children);
  node.type = 'button';
  node.title = title;
  node.setAttribute('aria-label', title);
  node.addEventListener('click', action);
  return node;
}
const smallButton = (title, icon, action) => button(title, 'icon-btn', action, icons(icon));
const tile = (group, icon = categories[group][1]) => el('span', 'tile ' + group, icons(icon));
const plural = n => n === 1 ? '1 arquivo' : `${n} arquivos`;
const readable = e => String(e?.message || e).replace(/^Error invoking remote method .*?Error: /, '');
const clean = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const size = bytes => {
  const index = Math.min(3, Math.floor(Math.log(Math.max(1, bytes)) / Math.log(1024)));
  return `${(bytes / 1024 ** index).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${['B','KB','MB','GB'][index]}`;
};
const state = {
  kind: 'image', files: [], values: defaults('image'), drafts: new Map(),
  outputDir: null, destinations: {}, choosing: false, sending: false,
  explicit: false, remember: localStorage.getItem('remember') !== 'false',
  tasks: new Map(), filter: 'all', activity: false, paused: false, version: '1.0.0',
};
let toastTimer;
function notify(message, action, actionLabel = 'Ver atividade') {
  clearTimeout(toastTimer);
  $('message').textContent = message;
  $('toast-action').hidden = !action;
  $('toast-action').textContent = actionLabel;
  $('toast-action').onclick = () => { $('toast').hidden = true; action(); };
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 6200);
}
$('dismiss').onclick = () => { $('toast').hidden = true; };

function changePage(activity) {
  state.activity = activity;
  $('title').textContent = activity ? 'Atividade' : 'Nova conversão';
  $('workspace').hidden = activity;
  $('activity').hidden = !activity;
  $(activity ? 'history' : 'home').setAttribute('aria-current', 'page');
  $(activity ? 'home' : 'history').removeAttribute('aria-current');
  $('toast').hidden = true;
  if (activity) renderJobs();
}
function setDark(dark) {
  document.documentElement.classList.toggle('dark', dark);
  localStorage.setItem('dark', dark);
  $('theme').title = dark ? 'Usar tema claro' : 'Usar tema escuro';
  $('theme').setAttribute('aria-label', $('theme').title);
  $('theme').replaceChildren(icons(dark ? 'sun' : 'moon'));
  bridge?.setTheme(dark).catch(() => {});
}
function compact(value) {
  document.documentElement.classList.toggle('compact', value);
  $('collapse').title = value ? 'Expandir menu' : 'Recolher menu';
  $('collapse').setAttribute('aria-label', $('collapse').title);
  document.querySelectorAll('#sidebar button[title]').forEach(b => b.setAttribute('aria-label', b.title));
}
const narrow = matchMedia('(max-width: 1040px)');
const layout = () => compact(narrow.matches || localStorage.getItem('compact') === 'true');
narrow.addEventListener('change', layout);
$('collapse').onclick = () => {
  const hide = !document.documentElement.classList.contains('compact');
  compact(hide);
  localStorage.setItem('compact', hide);
};
$('theme').onclick = () => setDark(!document.documentElement.classList.contains('dark'));
$('history').onclick = () => changePage(true);
$('home').onclick = $('go-home').onclick = () => changePage(false);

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
$('preferences').onclick = () => dialog('Preferências',
  el('h3', '', 'Aparência'),
  toggle('Tema escuro', document.documentElement.classList.contains('dark'), setDark),
  toggle('Menu compacto', document.documentElement.classList.contains('compact'), value => {
    compact(value);
    localStorage.setItem('compact', value);
  }),
  el('h3', '', 'Conversões'),
  toggle('Lembrar ajustes de cada operação', state.remember, value => {
    state.remember = value;
    localStorage.setItem('remember', value);
  }),
  el('p', 'muted', 'Os ajustes são salvos ao converter. A pasta escolhida e o histórico valem apenas para esta sessão.'),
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

function updateDestination() {
  const folder = state.destinations[state.kind] || 'Mídias convertidas';
  $('folder-name').textContent = state.outputDir ? base(state.outputDir) || state.outputDir : folder;
  $('destination').title = state.outputDir || `Downloads / Mídias convertidas / ${folder}`;
  $('auto-folder').hidden = !state.outputDir;
}
$('destination').onclick = async () => {
  if (!bridge) return desktopOnly();
  try {
    const folder = await bridge.pickOutput();
    if (folder) { state.outputDir = folder; updateDestination(); }
  } catch (e) { notify(readable(e)); }
};
$('auto-folder').onclick = () => { state.outputDir = null; updateDestination(); };
$('reset').onclick = () => {
  state.values = defaults(state.kind);
  renderOptions();
  notify('Ajustes restaurados para esta conversão.');
};
$('preset').onchange = () => {
  const entry = modes[state.kind].presets[$('preset').value];
  if (entry) {
    state.values = { ...defaults(state.kind), ...entry[1] };
    renderOptions();
    $('preset').value = modes[state.kind].presets.indexOf(entry);
  }
};

function setValue(key, value) {
  state.values[key] = value;
  matchPreset();
  if (key === 'width' && state.kind === 'image') updateSelectionInfo();
}
function control(field) {
  const id = 'option-' + field.key;
  const value = state.values[field.key];
  const caption = el('label', '', field.label);
  const container = el('div', 'field', caption);
  caption.htmlFor = id;
  if (field.type === 'toggle') {
    return toggle(field.label, value, v => setValue(field.key,v));
  }
  if (field.type === 'choice') {
    caption.removeAttribute('for');
    caption.id = id;
    const segments = el('div', 'segments');
    segments.setAttribute('role','group');
    segments.setAttribute('aria-labelledby',id);
    field.list.forEach((fmt, index) => {
      const option = button(label(fmt), '', () => {
        setValue(field.key, fmt);
        renderFields();
        $('fields').querySelectorAll('.segments button')[index].focus();
      }, label(fmt));
      option.setAttribute('aria-pressed', value === fmt);
      segments.append(option);
    });
    container.append(segments);
    return container;
  }
  const input = el('input');
  input.id = id;
  input.type = field.type === 'name' ? 'text' : field.type;
  if (field.type === 'name') input.maxLength = 110;
  else { input.min = field.min; input.max = field.max; }
  input.value = value;
  input.placeholder = ({ columns: 'Automático', outputName: 'Nome automático', fps: 'Do arquivo' })[field.key] || 'Original';
  if (field.type === 'range') {
    const badge = el('span', 'range-value');
    const update = () => {
      badge.textContent = input.value + '%';
      input.style.setProperty('--value', `${(input.value - field.min) * 100 / (field.max - field.min)}%`);
    };
    input.oninput = () => { update(); setValue(field.key, Number(input.value)); };
    update();
    caption.append(badge);
    container.append(input);
  } else {
    input.oninput = () => setValue(field.key, input.value);
    container.append(el('div','number',input,el('span','',field.unit || '')));
  }
  return container;
}
function renderFields() {
  const mode = modes[state.kind];
  $('fields').replaceChildren(...mode.fields.filter(f => visible(f, state.values)).map(control));
  let hint = mode.note;
  if (state.kind === 'image' && state.values.targetFormat === 'jpg')
    hint = 'JPG não preserva transparência ou animação.';
  if (state.kind === 'image' && state.values.targetFormat === 'png')
    hint = 'PNG sem redução de cores. Imagens animadas usam o primeiro quadro.';
  if (!mode.fields.length && !hint) hint = `Saída em ${mode.output} · Um arquivo por documento.`;
  $('hint').hidden = !hint;
  $('hint').textContent = hint;
  updateSelectionInfo();
}
function matchPreset() {
  const mode = modes[state.kind];
  const matched = mode.presets.findIndex(([,opts]) => {
    const preset = { ...defaults(state.kind), ...opts };
    return mode.fields.filter(f => visible(f, preset)).every(f => String(preset[f.key]) === String(state.values[f.key]));
  });
  $('preset').value = matched < 0 ? '' : matched;
}
function renderOptions() {
  const mode = modes[state.kind];
  $('mode').replaceChildren(icons(categories[mode.group][1]),el('span','',mode.title),icons('chevron-down'));
  $('preset-field').hidden = mode.presets.length === 0;
  $('preset').replaceChildren(new Option('Personalizado', ''), ...mode.presets.map(([name],i) => new Option(name, i)));
  matchPreset();
  renderFields();
  updateDestination();
  $('accept').textContent = state.explicit ? mode.inputs.map(label).join('  ·  ') : 'Imagens, vídeos, áudios e documentos';
}

let selectionVersion = 0;
async function selectMode(kind, provided, explicit = true) {
  if (state.sending) return false;
  if (!state.files.every(f => accepts(kind, f.path))) {
    notify('A seleção atual é incompatível. Remova os arquivos antes de trocar de operação.');
    return false;
  }
  const version = ++selectionVersion;
  if (state.kind !== kind) state.drafts.set(state.kind, state.values);
  const existing = state.kind === kind ? state.values : state.drafts.get(kind);
  state.kind = kind;
  state.explicit = explicit;
  state.values = { ...defaults(kind), ...(provided || existing) };
  const initial = JSON.stringify(state.values);
  changePage(false);
  renderOptions();
  document.querySelector('.options').scrollTop = 0;
  if (!provided && !existing && bridge && state.remember) {
    const saved = await bridge.getLastPreset(kind).catch(() => null);
    if (version !== selectionVersion || initial !== JSON.stringify(state.values)) return false;
    if (saved) {
      try {
        const past = optionsFor(kind, saved);
        if (past.bitrate) past.bitrate = parseInt(past.bitrate,10);
        Object.assign(state.values, past);
        renderOptions();
      } catch { /* Valores de versões antigas incompatíveis mantêm o padrão. */ }
    }
  }
  return true;
}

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

async function addFiles(files) {
  if (state.sending || $('modal').open) return;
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
  if (rejected) notify(`${plural(rejected)} fora da seleção. Aceitos neste modo: ${modes[state.kind].inputs.map(label).join(', ')}.`, () => tools(), 'Ver formatos');
  else if (duplicates) notify(`Já na seleção: ${plural(duplicates)}.`);
}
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
    !n ? 'Converter' : state.kind === 'image-pdf' ? 'Criar PDF' :
    state.kind === 'spritesheet' ? 'Criar spritesheet' : 'Converter ' + plural(n);
  const type = state.values.targetFormat || state.values.imageFormat;
  const out = type ? label(type) : modes[state.kind].output;
  const info = state.kind === 'image-pdf' ? '1 PDF · ' + (n === 1 ? '1 página' : n + ' páginas') :
    grouped(state.kind) ? '1 spritesheet · ' + out :
    state.kind === 'video-spritesheet' ? out + ' por vídeo' :
    state.kind.endsWith('-image') ? out + ' por página' :
    plural(n) + ' ' + out;
  const width = Number(state.values.width);
  const scale = state.kind === 'image' && Number.isInteger(width) && width > 0 && width <= 16384
    ? ' · até ' + width + ' px de largura' : '';
  const total = size(state.files.reduce((sum,f) => sum + f.size,0));
  $('selection-info').replaceChildren(el('span','',info + scale), el('span','',total + ' de entrada'));
}
async function compareImage(file) {
  if (!bridge || state.kind !== 'image') return;
  let options;
  try { options = optionsFor('image',state.values); }
  catch (e) { return notify(readable(e)); }
  const wait = el('p','muted','Processando uma cópia temporária com seus ajustes…');
  dialog('Comparar imagem',wait);
  const live = () => wait.isConnected && $('modal').open;
  try {
    const result = await bridge.compare({file:file.path,options});
    if (!live()) return;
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
    const name = el('p','filename',base(file.path));
    const done = button('Voltar aos ajustes','text-btn',() => $('modal').close(),'Voltar aos ajustes');
    const foot = el('div','comparison-footer',el('p','muted','Arraste a divisão ou use as setas do teclado.'),done);
    $('modal').classList.add('comparison');
    $('modal-body').replaceChildren(name,summary,stage,foot);
    control.focus();
  } catch (e) {
    if (live()) wait.textContent = /24 megapixels|prévia anterior/.test(readable(e)) ? readable(e) :
      'Não foi possível gerar a prévia. Confira a imagem e os ajustes.';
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

function renderFiles() {
  previews.disconnect();
  waiting.clear();
  const n = state.files.length;
  $('selection').hidden = !n;
  $('select-files').hidden = !!n;
  $('quick').hidden = !!n;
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

// A lista nunca regride uma tarefa pronta para um estado antigo da resposta IPC.
const active = task => ['pending','running'].includes(task.status);
const statuses = {
  pending:['Aguardando','clock-3'], running:['Convertendo','loader-circle'],
  completed:['Concluída','circle-check'], failed:['Falhou','circle-alert'], cancelled:['Cancelada','ban'],
};
function taskBadge(task) {
  const [title,icon] = statuses[task.status];
  return el('span','job-status '+task.status,icons(icon),title);
}
function merge(task) {
  const prev = state.tasks.get(task.id);
  if (prev && (!active(prev) || (prev.status === 'running' && task.status === 'pending'))) return;
  state.tasks.set(task.id, task);
  if ($('modal').open && $('modal').dataset.taskId === task.id) jobDetails(task);
}
async function submit(retry) {
  if (!bridge) return desktopOnly();
  if (state.sending || (!retry && !state.files.length)) return;
  state.sending = true;
  updateSelectionInfo();
  $('workspace').inert = true;
  try {
    const kind = retry?.kind || state.kind;
    const tasks = await bridge.enqueueTasks({
      kind, filePaths: retry?.inputPaths || state.files.map(f => f.path),
      options: optionsFor(kind,retry?.options || state.values),
      remember: !retry && state.remember,
      outputDir: retry ? retry.options.outputDir : state.outputDir,
    });
    tasks.forEach(merge);
    if (!retry) {
      state.files = [];
      state.explicit = false;
      renderFiles();
      renderOptions();
    }
    state.filter = 'all';
    changePage(true);
    $('job-list').scrollTop = 0;
    document.querySelector('[data-filter="all"]').focus();
  } catch (e) {
    notify(readable(e));
  } finally {
    state.sending = false;
    $('workspace').inert = false;
    updateSelectionInfo();
  }
}
$('convert-btn').onclick = () => submit();
function reveal(path) { bridge.openInFolder(path).catch(e => notify(readable(e))); }
function reason(task) {
  const error = task.errorMessage || 'Falha na conversão.';
  if (/ENOENT|não encontrado|não existe|inexistente/i.test(error)) return 'Confira o arquivo de origem e a instalação do conversor.';
  if (/EACCES|EPERM|permission denied/i.test(error)) return 'Sem permissão. Confira a pasta de saída.';
  if (/ENOSPC/i.test(error)) return 'Espaço insuficiente na pasta de saída.';
  if (/unsupported image format|corrupt|bad header|invalid image|premature end/i.test(error))
    return 'Não foi possível ler a imagem. Confira o formato ou tente outra cópia.';
  if (/ffmpeg retornou|Invalid data found|identify|formato inv|não gerou/i.test(error))
    return 'Não foi possível converter. Confira o formato e os ajustes.';
  return 'Confira o arquivo e os ajustes. Abra os detalhes para saber mais.';
}
function jobDetails(task) {
  const mode = modes[task.kind];
  const els = [taskBadge(task), el('h3','',plural(task.inputPaths.length) + ' de entrada'),
    ...task.inputPaths.map(p => el('div','path',p))];
  for (const field of mode.fields) {
    const v = task.options[field.key];
    if (v === undefined) continue;
    const display = field.type === 'choice' ? label(v) : field.type === 'toggle' ? (v ? 'Sim' : 'Não') :
      field.key === 'bitrate' ? parseInt(v,10) : v;
    els.push(el('div','muted',`${field.label} · ${display} ${field.unit || ''}`));
  }
  if (task.elapsedMs != null) els.push(el('div','muted','Tempo de conversão · ' + duration(task.elapsedMs)));
  if (task.outputBytes != null) els.push(el('div','muted','Tamanho total · ' + size(task.outputBytes)));
  if (task.resultPaths?.length) {
    els.push(el('h3','','Mostrar na pasta'), ...task.resultPaths.map(p => button(p,'path',() => reveal(p),p)));
  }
  if (task.errorMessage) els.push(el('p','muted',reason(task)),el('h3','','Detalhes técnicos'),el('pre','',task.errorMessage.slice(-4000)));
  dialog(mode.title,...els);
  $('modal').dataset.taskId = task.id;
}
function duration(ms) {
  if (ms < 1000) return ms + ' ms';
  if (ms < 60000) return (ms/1000).toLocaleString('pt-BR',{maximumFractionDigits:1}) + ' s';
  return Math.floor(ms/60000) + ' min ' + Math.floor(ms/1000%60) + ' s';
}
function jobRow(task) {
  const mode = modes[task.kind];
  const first = base(task.inputPaths[0]);
  const name = task.inputPaths.length > 1 ? `${first} + ${task.inputPaths.length-1}` : first;
  const format = task.options.targetFormat || task.options.imageFormat;
  const subtitle = task.status === 'failed' ? reason(task) : mode.title + (format ? ' · '+label(format) : '') +
    (task.resultPaths?.length > 1 ? ' · ' + plural(task.resultPaths.length) : '') +
    (task.outputBytes != null ? ' · ' + size(task.outputBytes) : '') +
    (task.elapsedMs != null ? ' · ' + duration(task.elapsedMs) : '');
  const details = button('Ver detalhes · '+name,'details',() => jobDetails(task),
    el('span','filename',name),el('small','',subtitle));
  const actions = el('div','action-set');
  if (task.status === 'completed') {
    const many = task.resultPaths.length > 1;
    const title = many ? 'Ver saídas' : 'Mostrar na pasta';
    actions.append(button(title,'text-btn',() => many ? jobDetails(task) : reveal(task.resultPaths[0]),icons('folder-open'),title));
  } else if (task.status === 'pending') {
    actions.append(button('Cancelar','text-btn',async () => {
      if (!await bridge.cancelPending(task.id)) notify('A conversão já começou.');
    },'Cancelar'));
  } else if (!active(task)) {
    actions.append(button('Tentar novamente','text-btn',() => submit(task),icons('rotate-cw'),'Tentar novamente'));
  }
  actions.append(smallButton('Ver detalhes · '+name,'ellipsis',() => jobDetails(task)));
  const row = el('div','row',tile(mode.group),details,taskBadge(task),actions);
  row.dataset.id = task.id;
  row.dataset.status = task.status;
  return row;
}
function renderJobs() {
  const tasks = Array.from(state.tasks.values());
  const pending = tasks.filter(active).length;
  $('count').hidden = !pending;
  $('count').textContent = pending;
  if (!state.activity) return;
  const filter = state.filter;
  document.querySelectorAll('[data-filter]').forEach(b => b.setAttribute('aria-pressed',b.dataset.filter === filter));
  const matches = tasks.filter(t => filter === 'all' || (filter === 'active' ? active(t) : t.status === filter));
  $('clear').disabled = tasks.length === pending;
  $('paused').hidden = !state.paused;
  const pause = $('pause');
  if (pause.getAttribute('aria-pressed') !== String(state.paused)) {
    pause.setAttribute('aria-pressed',state.paused);
    pause.title = state.paused ? 'Retomar a fila' : 'Pausar antes do próximo arquivo';
    pause.replaceChildren(icons(state.paused ? 'play' : 'pause'),state.paused ? 'Retomar fila' : 'Pausar fila');
  }
  $('empty').hidden = matches.length > 0;
  $('job-list').hidden = matches.length === 0;
  $('empty').querySelector('h2').textContent = tasks.length ? 'Nada neste filtro' : 'Sem atividades';
  $('empty').querySelector('p').textContent = tasks.length ? 'Experimente outro filtro para consultar as tarefas.' : 'As conversões desta sessão aparecerão aqui.';
  const list = $('job-list');
  const rows = new Map(Array.from(list.children,n => [n.dataset.id,n]));
  // Mantém o foco e as linhas já exibidas durante atualizações da fila.
  let next = list.firstChild;
  for (const task of matches.reverse()) {
    const previous = rows.get(task.id);
    const row = previous?.dataset.status === task.status ? previous : jobRow(task);
    if (previous && previous !== row) {
      if (next === previous) next = row;
      previous.replaceWith(row);
    }
    if (row !== next) list.insertBefore(row,next);
    next = row.nextSibling;
    rows.delete(task.id);
  }
  for (const node of rows.values()) node.remove();
  const total = status => tasks.filter(t => t.status === status).length;
  $('summary').textContent = [
    pending && `Na fila · ${pending}`,
    total('completed') && `Concluídas · ${total('completed')}`,
    total('failed') && `Falhas · ${total('failed')}`,
    total('cancelled') && `Canceladas · ${total('cancelled')}`,
  ].filter(Boolean).join('     /     ');
}
document.querySelectorAll('[data-filter]').forEach(node => {
  node.onclick = () => { state.filter = node.dataset.filter; renderJobs(); };
});
$('clear').onclick = async () => {
  const removed = await bridge.clearFinished();
  removed.forEach(id => state.tasks.delete(id));
  renderJobs();
  notify('Histórico atualizado. Os arquivos foram mantidos.');
};
$('pause').onclick = async () => {
  if (!bridge) return desktopOnly();
  $('pause').disabled = true;
  try { state.paused = await bridge.setPaused(!state.paused); renderJobs(); }
  catch (e) { notify(readable(e)); }
  finally { $('pause').disabled = false; }
};
let scheduled = false;
bridge?.onQueueEvent(({ type, task, paused }) => {
  state.paused = paused;
  if (task) merge(task);
  if (!scheduled) {
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; renderJobs(); });
  }
  if (type === 'idle') {
    renderJobs();
    if (!state.activity) notify('Processamento finalizado.', () => changePage(true));
  }
});
document.addEventListener('keydown', e => {
  if ($('modal').open || e.repeat) return;
  const action = ({
    'ctrl+o': chooseFiles, 'ctrl+k': () => tools(), 'ctrl+1': () => changePage(false),
    'ctrl+2': () => changePage(true), 'ctrl+enter': () => { if (!state.activity) submit(); },
    f1: () => $('help').click(),
  })[(e.ctrlKey ? 'ctrl+' : '') + e.key.toLowerCase()];
  if (action) { e.preventDefault(); action(); }
});

async function start() {
  setDark(localStorage.getItem('dark') === 'true');
  layout();
  renderOptions();
  renderFiles();
  if (!bridge) return;
  const session = await bridge.getSession();
  state.version = session.version;
  state.paused = session.paused;
  $('version').textContent = 'v' + session.version;
  state.destinations = session.destinations;
  session.tasks.forEach(merge);
  renderJobs();
  updateDestination();
  if (!selectionVersion && state.remember) {
    const initial = state.kind;
    const saved = await bridge.getLastPreset(initial);
    if (saved && !selectionVersion && !state.files.length) {
      try { state.values = { ...defaults(initial), ...optionsFor(initial,saved) }; } catch {}
      renderOptions();
    }
  }
}
start().catch(e => notify(readable(e)));
