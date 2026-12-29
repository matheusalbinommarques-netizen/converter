'use strict';

const { categories, defaults } = window.ConverterCatalog;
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
  tab:'basic', rename:{}, parallel:1, listOnly:false, pageOrder:null,
  kind: 'image', profiles: [], files: [], values: defaults('image'), drafts: new Map(),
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
  if (activity) document.dispatchEvent(new Event('page-change'));
}
export { state, bridge, $, base, icons, el, button, smallButton, tile, plural, readable, clean, size, notify, changePage };
