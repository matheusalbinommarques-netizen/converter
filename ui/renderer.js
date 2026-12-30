import './automation.js';
import { recovery,review } from './restore.js';
import { renderFavorites } from './profiles.js';
import { state, bridge, $, readable, notify, changePage } from './state.js';
const { defaults, optionsFor } = window.ConverterCatalog;
import { renderOptions, selectionVersion, updateDestination } from './form.js';
import { chooseFiles, renderFiles } from './selection.js';
import { tools } from './dialogs.js';
import { setDark, layout } from './appearance.js';
import { submit, renderJobs, merge } from './activity.js';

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
  renderFavorites(session.profiles);
  state.flows=session.flows;
  state.explorer=session.explorer;
  state.parallel=session.parallel;
  if(session.recoveryError) notify('Não foi possível ler a recuperação desta sessão.');
  if(session.recovery.length) recovery(session.recovery);
  state.version = session.version;
  state.paused = session.paused;
  $('version').textContent = 'v' + session.version;
  state.destinations = session.destinations;
  session.tasks.forEach(merge);
  renderJobs();
  updateDestination();
  let launches=Promise.resolve();
  await bridge.onExplorer(({kind,options,files})=>{
    launches=launches.then(async()=>{
      if($('modal').open) await new Promise(r=>$('modal').addEventListener('close',r,{once:true}));
      if(state.kind===kind && state.files.length && Object.entries(options).every(([k,v])=>state.values[k]===v)){
        const {addFiles}=await import('./selection.js');
        await addFiles(files);
      } else await review({kind,options},files);
    }).catch(e=>notify(readable(e)));
  });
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
