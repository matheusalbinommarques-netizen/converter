import { state, bridge, $, base, icons, el, button, smallButton, tile, plural, readable, size, notify, changePage } from './state.js';
const { modes, optionsFor, label } = window.ConverterCatalog;
import { renderOptions } from './form.js';
import { desktopOnly, updateSelectionInfo, renderFiles } from './selection.js';
import { dialog } from './dialogs.js';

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
async function submit(retry,flowId) {
  if (!bridge) return desktopOnly();
  if (state.sending || (!retry && $('convert-btn').disabled)) return;
  state.sending = true;
  updateSelectionInfo();
  $('workspace').inert = true;
  try {
    const kind = retry?.kind || state.kind;
    const tasks = await bridge.enqueueTasks({
      kind, filePaths: retry?.inputPaths || state.files.map(f => f.path),
      options: optionsFor(kind,retry?.options || state.values),
      remember: !retry && state.remember,
      rename: retry ? undefined : state.rename,
      flowId,
      retryIds: retry ? (retry.retryIds || [retry.id]) : undefined,
      pageOrder: retry ? retry.options.pageOrder : state.pageOrder,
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
  if(task.options.flowName) return task.options.flowName+' · '+error;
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
  if(task.options.flowName) els.push(el('strong','','Fluxo · '+task.options.flowName));
  if (task.inputBytes != null) els.push(el('div','muted','Tamanho de entrada · '+size(task.inputBytes)));
  if (task.elapsedMs != null) els.push(el('div','muted','Tempo de conversão · ' + duration(task.elapsedMs)));
  if (task.outputBytes != null) els.push(el('div','muted','Tamanho total · ' + size(task.outputBytes)));
  if (task.resultPaths?.length) {
    els.push(el('h3','','Mostrar na pasta'), ...task.resultPaths.map(p => button(p,'path',() => reveal(p),p)));
  }
  if(task.warning) els.push(el('p','warning',task.warning));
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
  if(task.warning) details.append(el('small','warning',task.warning));
  const actions = el('div','action-set');
  if (task.status === 'completed') {
    const many = task.resultPaths.length > 1;
    const title = many ? 'Ver saídas' : 'Mostrar na pasta';
    actions.append(button(title,'text-btn',() => many ? jobDetails(task) : reveal(task.resultPaths[0]),icons('folder-open'),title));
  } else if (active(task) && !task.publishing && !task.cancelling) {
    actions.append(button('Cancelar','text-btn',async () => {
      try { if (!await bridge.cancelTask(task.id)) notify('A saída já está sendo salva.'); }
      catch (e) { notify(readable(e)); }
    },'Cancelar'));
  } else if (!active(task)) {
    actions.append(button('Tentar novamente','text-btn',() => submit(task),icons('rotate-cw'),'Tentar novamente'));
  }
  actions.append(smallButton('Ver detalhes · '+name,'ellipsis',() => jobDetails(task)));
  const row = el('div','row',tile(mode.group),details,taskBadge(task),actions);
  if (task.status === 'running') updateProgress(row,task);
  row.dataset.id = task.id;
  row.dataset.status = task.status;
  return row;
}
function updateProgress(row, task) {
  const { stage, percent, etaMs } = task.progress || {};
  const details = row.querySelector('.details');
  details.querySelector('small').textContent = [stage, percent != null && percent + '%',
    etaMs > 0 && 'Restam cerca de ' + duration(etaMs)].filter(Boolean).join(' · ');
  let bar = details.querySelector('progress');
  if (!bar) {
    bar = el('progress');
    bar.max = 100;
    bar.setAttribute('aria-label','Progresso da conversão');
    details.append(bar);
  }
  if (percent == null) bar.removeAttribute('value');
  else bar.value = percent;
  if (task.publishing || task.cancelling) row.querySelector('.action-set .text-btn')?.remove();
}

function batchHeader(batch) {
  const done = batch.completed + batch.failed.length + batch.cancelled;
  const stats = [batch.completed + (batch.completed === 1 ? ' concluída' : ' concluídas'), batch.failed.length && batch.failed.length + (batch.failed.length === 1 ? ' falha' : ' falhas'),
    batch.cancelled && batch.cancelled + (batch.cancelled === 1 ? ' cancelada' : ' canceladas'), batch.elapsed && duration(batch.elapsed)];
  if (batch.input != null) stats.push(size(batch.input) + ' de entrada');
  if (batch.completed && batch.output != null) {
    stats.push(size(batch.output) + ' de saída');
    if (batch.convertedInput != null) {
      const diff = batch.convertedInput - batch.output;
      stats.push(diff === 0 ? 'Mesmo tamanho' : size(Math.abs(diff)) + (diff > 0 ? ' a menos' : ' a mais'));
    }
  }
  const header = el('div','batch',
    el('div','',el('strong','','Lote ' + batch.number + ' · ' + done + ' de ' + batch.tasks.length + (batch.tasks.length === 1 ? ' finalizada' : ' finalizadas')),
      el('small','',stats.filter(Boolean).join(' · '))));
  header.dataset.id = 'batch-'+batch.id;
  if (batch.file) header.append(button('Mostrar resultado na pasta','text-btn', () => reveal(batch.file),icons('folder-open'),'Ver pasta'));
  if (batch.failed.length && done === batch.tasks.length) {
    header.append(button('Repetir falhas','text-btn retry-batch', () => submit(window.ConverterBatches.retryBatch(batch)),
      icons('rotate-cw'),'Repetir falhas'));
  }
  return header;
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
  const groups = window.ConverterBatches.batchesOf(tasks);
  let next = list.firstChild, lastBatch;
  for (const task of matches.reverse()) {
    if (lastBatch !== task.batchId) {
      lastBatch = task.batchId;
      const header = batchHeader(groups.get(lastBatch));
      const old = rows.get(header.dataset.id);
      if (old && old.textContent === header.textContent) {
        if (old !== next) list.insertBefore(old,next);
        next = old.nextSibling;
      } else {
        list.insertBefore(header,next);
        if (old === next) next = old.nextSibling;
        old?.remove();
      }
      rows.delete(header.dataset.id);
    }
    const previous = rows.get(task.id);
    if (previous?.dataset.status === 'running' && task.status === 'running') updateProgress(previous, task);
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

document.addEventListener('page-change', renderJobs);

export { submit, renderJobs, merge };
