import { $, state, bridge, el, button, readable, notify } from './state.js';
import { selectMode } from './form.js';
import { dialog, toggle } from './dialogs.js';
const { modes, optionsFor } = window.ConverterCatalog;

async function apply(profile) {
  $('modal').close();
  if (await selectMode(profile.kind,profile.options)) notify('Perfil aplicado · ' + profile.name);
}

export function renderFavorites(profiles) {
  state.profiles = profiles;
  const bar = $('favorites');
  const favorites = profiles.filter(p=>p.pinned);
  bar.hidden = !favorites.length;
  bar.replaceChildren(...favorites.map(profile => button(profile.name + ' · ' + modes[profile.kind].title,
    'favorite', () => apply(profile), '★ ' + profile.name)));
}

function editor(profile) {
  const name = el('input','control');
  name.id = 'profile-name';
  name.maxLength = 64;
  name.placeholder = 'Fotos para meu site';
  name.value = profile?.name || '';
  const label = el('label','','Nome do perfil');
  label.htmlFor = name.id;
  let pinned = profile?.pinned ?? true;
  const error = el('p','profile-error');
  error.setAttribute('role','alert');
  const same = profile && profile.kind === state.kind;
  let replace = !profile;
  const save = button('Salvar perfil','primary',async () => {
    save.disabled = true;
    try {
      const value = { id:profile?.id, name:name.value, pinned, kind:profile?.kind || state.kind,
        options:replace ? optionsFor(state.kind,state.values) : profile.options };
      renderFavorites(await bridge.changeProfile({action:'save',value}));
      manage();
    } catch (e) { error.textContent = readable(e); }
    finally { save.disabled = false; }
  },'Salvar perfil');
  save.id = 'profile-save';
  name.onkeydown = e => { if (e.key === 'Enter') save.click(); };
  dialog(profile ? 'Editar perfil' : 'Novo perfil',
    el('p','muted',modes[profile?.kind || state.kind].title + ' · Os arquivos e a pasta de saída ficam fora do perfil.'),
    el('div','field',label,name),toggle('Fixar nas conversões rápidas',pinned,v=>{ pinned=v; }),
    ...(same ? [toggle('Substituir pelos ajustes atuais',false,v=>{ replace=v; })] : []),
    error,el('div','profile-actions',button('Voltar','text-btn',manage,'Voltar'),save));
  name.focus();
}

function confirmDelete(profile) {
  const error = el('p','profile-error');
  const remove = button('Confirmar exclusão','primary',async () => {
    try {
      renderFavorites(await bridge.changeProfile({action:'delete',value:{id:profile.id}}));
      manage();
    } catch (e) { error.textContent = readable(e); }
  },'Excluir perfil');
  dialog('Excluir perfil',el('p','','Excluir “' + profile.name + '”?'),error,
    el('div','profile-actions',button('Voltar','text-btn',manage,'Voltar'),remove));
}

function manage() {
  if (!bridge) return;
  const rows = (state.profiles || []).map(profile => el('div','profile-row',
    button('Aplicar ' + profile.name, 'details', () => apply(profile),
      el('strong','filename',(profile.pinned ? '★ ' : '') + profile.name),
      el('small','',modes[profile.kind].title)),
    button('Editar perfil','text-btn',()=>editor(profile),'Editar'),
    button('Excluir perfil','text-btn',()=>confirmDelete(profile),'Excluir')));
  const create = button('Salvar ajustes atuais','primary',()=>editor(),'Salvar ajustes atuais');
  create.id = 'profile-create';
  dialog('Meus perfis',el('p','muted','Selecione um perfil para aplicá-lo. Para atualizar os ajustes, aplique o perfil, ajuste a conversão e escolha Editar.'),
    ...rows,create);
}

$('profiles').onclick = manage;
