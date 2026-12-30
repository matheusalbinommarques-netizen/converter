import { state, bridge, $, base, icons, el, button, readable, notify, changePage } from './state.js';
const { categories, modes, defaults, optionsFor, visible, label, accepts } = window.ConverterCatalog;
import { desktopOnly, updateSelectionInfo } from './selection.js';
import { toggle } from './dialogs.js';

function updateDestination() {
  const folder = state.destinations[state.kind] || 'Mídias convertidas';
  $('folder-name').textContent = state.outputDir ? base(state.outputDir) || state.outputDir : folder;
  $('destination').title = state.outputDir || `Downloads / Mídias convertidas / ${folder}`;
  $('auto-folder').hidden = !state.outputDir;
  document.dispatchEvent(new Event('plan-change'));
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
    if(entry[1].targetKB) document.querySelector('[data-tab="extra"]').click();
  }
};

function setValue(key, value) {
  state.values[key] = value;
  matchPreset();
  if (state.kind === 'spritesheet-video') sheetPreview.edit(key);
  if (['targetKB','targetMB'].includes(key)) {
    const next = modes[state.kind].fields.filter(f=>visible(f,state.values) && section(f)===state.tab);
    if (next.length!==$('fields').childElementCount) {
      renderFields();
      $('option-'+key)?.focus();
    }
  }
  if (key==='keepMetadata') renderFields();
  else if (state.kind!=='spritesheet-video') updateSelectionInfo();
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
  if (field.type === 'color') {
    input.type = 'color';
    input.value = value;
    const hex = el('span', '', value.toUpperCase());
    input.oninput = () => {
      setValue(field.key, input.value);
      hex.textContent = input.value.toUpperCase();
    };
    const white = button('Restaurar fundo branco', 'text-btn', () => {
      input.value = '#ffffff';
      input.oninput();
    }, 'Branco');
    container.append(el('div', 'control color-field', input, hex, white));
    return container;
  }
  input.type = field.type === 'name' ? 'text' : field.type;
  if (field.type === 'name') input.maxLength = 110;
  else { input.min = field.min; input.max = field.max; }
  input.value = value;
  if(field.time) input.step='0.001';
  input.placeholder = ['targetKB','targetMB'].includes(field.key) ? 'Sem meta' : ({ columns: 'Automático', outputName: 'Nome automático', fps: 'Do arquivo' })[field.key] || 'Original';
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
const sheetPreview = window.createSheetPreview({ state, control, button, el, renderFields, base });
function section(f){
  if(f.key==='outputName') return 'dest';
  return ['gpu','minWidth','minQuality','targetKB','targetMB','keepMetadata','bitrate','crf','removeAudio','dpi'].includes(f.key) ? 'extra':'basic';
}
for(const btn of $('settings-tabs').children) btn.onclick=()=>{
  state.tab=btn.dataset.tab;
  renderFields();
  document.querySelector('.options').scrollTop=0;
};
function renderFields() {
  const mode = modes[state.kind];
  const basic=state.tab==='basic', dest=state.tab==='dest';
  for(const b of $('settings-tabs').children) b.setAttribute('aria-pressed',b.dataset.tab===state.tab);
  $('mode').parentElement.hidden=!basic;
  $('preset-field').hidden=!basic || !mode.presets.length;
  $('destination-settings').hidden=!dest;
  if(dest) $('destination-settings').prepend($('folder-field'));
  else document.querySelector('.output').prepend($('folder-field'));
  const controls = state.kind==='spritesheet-video' && basic ? sheetPreview.controls() :
    mode.fields.filter(f=>section(f)===state.tab && visible(f,state.values)).map(control);
  $('fields').replaceChildren(...controls);
  let hint = mode.note;
  if (state.kind === 'image' && state.values.targetFormat === 'jpg')
    hint = 'JPG não preserva transparência ou animação.';
  if (state.kind === 'image' && state.values.targetFormat === 'png')
    hint = 'PNG sem redução de cores. Imagens animadas usam o primeiro quadro.';
  if (!mode.fields.length && !hint) hint = `Saída em ${mode.output} · Um arquivo por documento.`;
  if (state.tab==='extra') {
    hint = 'Motor · '+mode.engine;
    if(state.kind==='video-mp3') hint='Codec · MP3';
    if(state.kind==='image'){
      const fmt=label(state.values.targetFormat);
      hint=fmt+' · A orientação é aplicada aos pixels. '+(state.values.keepMetadata
        ? 'Mantém os metadados compatíveis, inclusive GPS, se presente.'
        : 'Remove EXIF, GPS, XMP, IPTC e o perfil ICC original. Converte as cores para sRGB.');
      if(fmt!=='PNG') hint+=' A meta usa a qualidade e a largura do painel Básico como máximos.';
    } else if(state.kind==='video-convert') hint=(state.values.targetFormat==='webm'?'VP9 e Opus':'H.264 e AAC')+
      ' · A meta substitui o CRF e reserva 128 kbps para o áudio quando presente.';
    else if(state.kind==='pdf-compress') hint=mode.note;
    else if(state.kind==='audio-convert') hint='Codec · '+({mp3:'MP3',aac:'AAC',m4a:'AAC',flac:'FLAC',ogg:'Vorbis',wav:'PCM'})[state.values.targetFormat];
  }
  if(dest) hint='Os arquivos existentes são preservados. O destino será conferido ao salvar.';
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
  state.tab='basic';
  state.listOnly=false;
  const version = ++selectionVersion;
  if (state.kind !== kind) {
    state.drafts.set(state.kind, state.kind === 'spritesheet-video' ? {fps: state.values.fps} : state.values);
  }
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

export { selectMode, renderOptions, renderFields, sheetPreview, selectionVersion, updateDestination };
