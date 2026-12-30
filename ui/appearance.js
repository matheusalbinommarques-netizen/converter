import { bridge, $, icons, changePage } from './state.js';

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

export { setDark, compact, layout };
