'use strict';

// O editor mantém a grade automática por arquivo. Ajustes manuais valem para o lote.
window.createSheetPreview = function ({ state, control, button, el, renderFields, base }) {
  const panel = document.getElementById('sheet-preview');
  const canvas = panel.querySelector('canvas');
  const summary = document.getElementById('sheet-summary');
  const list = document.getElementById('file-list');
  const convert = document.getElementById('convert-btn');
  const { modes, optionsFor } = window.ConverterCatalog;
  const kind = 'spritesheet-video';
  const field = key => modes[kind].fields.find(f => f.key === key);
  const input = key => document.getElementById('option-' + key);
  const geometry = ['columns','rows','frameWidth','frameHeight','frameCount'];
  let current, info, image, resolved, failure;
  let pixels = false;
  let selection = [];
  let revision = 0;
  let customFps = false;

  let frame=0,clock=0,started=0,first=0;
  const counter=el('span','muted');
  const play=button('Reproduzir ou pausar','text-btn',()=>clock ? pause() : start(),'Reproduzir');
  const step=button('Avançar um quadro','text-btn',()=>{
    pause();
    frame=(frame+1)%resolved.frameCount;
    showFrame();
  },'Avançar');
  const grid=button('Ver grade','text-btn',()=>{pause();frame=0;draw(resolved);counter.textContent='';},'Grade');
  const bar=el('div','sheet-player',play,step,grid,counter);
  panel.append(bar);
  function pause(){
    cancelAnimationFrame(clock);
    clock=0;
    play.textContent='Reproduzir';
  }
  function showFrame(){
    const {columns,rows,frameCount}=resolved;
    const w=image.width/columns,h=image.height/rows;
    canvas.width=Math.max(1,Math.round(w));
    canvas.height=Math.max(1,Math.round(h));
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(image,(frame%columns)*w,Math.floor(frame/columns)*h,w,h,0,0,canvas.width,canvas.height);
    counter.textContent=(frame+1)+' / '+frameCount;
  }
  function start(){
    if(!resolved) return;
    first=frame;
    started=performance.now();
    play.textContent='Pausar';
    const tick=now=>{
      if(!resolved || panel.hidden || state.activity) return pause();
      frame=(first+Math.floor(Math.max(0,now-started)*resolved.fps/1000))%resolved.frameCount;
      showFrame();
      clock=requestAnimationFrame(tick);
    };
    tick(started);
  }

  function controls() {
    const tabs = el('div', 'segments grid-modes');
    for (const [value, title] of [[false, 'Colunas e linhas'], [true, 'Tamanho em px']]) {
      const tab = button(title, '', () => {
        if (pixels === value) return;
        pixels = value;
        for (const key of ['columns','rows','frameWidth','frameHeight']) state.values[key] = '';
        if (resolved && state.files.length === 1) {
          for (const key of pixels ? ['frameWidth','frameHeight'] : ['columns','rows'])
            state.values[key] = resolved[key];
        }
        renderFields();
        document.querySelector('.grid-modes [aria-pressed=true]')?.focus();
      }, title);
      tab.setAttribute('aria-pressed', String(pixels === value));
      tabs.append(tab);
    }
    const pair = pixels ? ['frameWidth','frameHeight'] : ['columns','rows'];
    return [el('div','field',el('label','','Definir grade por'), tabs),
      el('div','grid-pair', ...pair.map(key => control(field(key)))),
      control(field('frameCount')), control(field('fps'))];
  }

  function draw(grid) {
    const ctx = canvas.getContext('2d');
    const scale = Math.min(900 / image.width, 580 / image.height);
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (!grid) return;
    const { columns, rows, frameCount } = grid;
    const w = canvas.width / columns, h = canvas.height / rows;
    const row = Math.floor(frameCount / columns);
    ctx.fillStyle = 'rgba(15, 15, 30, .67)';
    ctx.fillRect((frameCount % columns) * w, row * h, canvas.width, h);
    ctx.fillRect(0, (row + 1) * h, canvas.width, canvas.height);
    ctx.beginPath();
    for (let x = 1; x < columns && w >= 2; x++) {
      ctx.moveTo(x*w,0); ctx.lineTo(x*w,canvas.height);
    }
    for (let y = 1; y < rows && h >= 2; y++) {
      ctx.moveTo(0,y*h); ctx.lineTo(canvas.width,y*h);
    }
    ctx.strokeStyle = '#24194a'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'white'; ctx.lineWidth = 1.5; ctx.stroke();
  }

  function display(){
    pause();frame=0;counter.textContent='';bar.hidden=true;
    resolved = null;
    convert.disabled = true;
    canvas.hidden = !image;
    summary.classList.toggle('invalid', Boolean(failure));
    summary.textContent = failure || 'Lendo a folha…';
    if (!image) return;
    const auto = info.metadata && window.resolveGrid(info);
    for (const key of [...geometry, 'fps']) {
      const element = input(key);
      if (element) element.placeholder = String(auto?.[key] ?? (key === 'fps' ? 12 : key === 'frameCount' ? 'Todos' : 'Informe'));
    }
    // A velocidade do JSON pode ser fracionária. Exiba o valor original
    // sem arredondá-lo nem gravá-lo no perfil de outras folhas.
    if (auto && selection.length === 1 && !customFps) {
      state.values.fps = '';
      if(input('fps')) input('fps').value = auto.fps;
    }
    try {
      const values = optionsFor(kind, state.values);
      resolved = window.resolveGrid(info, values);
      const { columns, rows, frameCount, frameWidth, frameHeight, fps } = resolved;
      if(input('frameCount')) input('frameCount').placeholder = String(frameCount);
      const source = auto && auto.columns === columns && auto.rows === rows ? 'JSON' : 'Manual';
      summary.textContent = source + ' · ' + columns + ' × ' + rows + ' · ' +
        frameCount + ' quadros de ' + frameWidth + ' × ' + frameHeight + ' px · ' +
        Number(fps.toFixed(3)) + ' fps';
      convert.disabled = state.sending;
      bar.hidden=false;
    } catch (error) {
      summary.classList.add('invalid');
      summary.textContent = error.message;
    }
    draw(resolved);
    canvas.setAttribute('aria-label', base(current.path) + ' · ' + summary.textContent);
  }

  async function show(file) {
    const request = ++revision;
    current = file;
    info = image = failure = null;
    display();
    try {
      const data = await window.api.sheetPreview(file.path);
      const preview = new Image();
      preview.src = data.url;
      await preview.decode();
      if (file !== current || request !== revision) return;
      info = data;
      image = preview;
      if (info.metadata && selection.length === 1 && !geometry.some(key => state.values[key])) {
        const defaults = window.resolveGrid(info);
        for (const key of [...(pixels ? ['frameWidth','frameHeight'] : ['columns','rows']), 'frameCount']) {
          state.values[key] = defaults[key];
          if(input(key)) input(key).value = defaults[key];
        }
      }
    } catch {
      if (file !== current || request !== revision) return;
      failure = 'Não foi possível ler a folha. Confira a imagem.';
    }
    display();
  }

  function update() {
    const enabled = state.kind === kind && state.files.length > 0;
    panel.hidden = !enabled;
    list.classList.toggle('with-grid', enabled);
    if (state.kind === kind && selection.length &&
        (!state.files.length || (selection.length === 1 && info?.metadata &&
          (state.files.length > 1 || !state.files.includes(current))))) {
      for (const key of geometry) {
        state.values[key] = '';
        if (input(key)) input(key).value = '';
      }
    }
    if (!enabled) {
      pause();
      if (selection.length) customFps = false;
      current = image = info = resolved = null;
      selection = [];
      return;
    }
    const changed = selection.length !== state.files.length || selection.some((file,i) => file !== state.files[i]);
    selection = [...state.files];
    if (!selection.includes(current)) show(selection[0]);
    else display();
    if (changed) highlight();
  }
  function highlight() {
    for (const row of list.children)
      row.querySelector('.see-grid')?.setAttribute('aria-pressed', String(row.file === current));
  }
  return {
    controls, update,
    edit(key) { if (key === 'fps') customFps = true; update(); },
    show(file) { show(file); highlight(); },
  };
};
