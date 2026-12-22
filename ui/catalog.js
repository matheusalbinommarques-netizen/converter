// O mesmo catálogo serve ao seletor do Electron e ao formulário da janela.
(function createCatalog(root) {
  'use strict';
  const categories = {
    images: ['Imagens', 'image'],
    video: ['Vídeos', 'video'],
    audio: ['Áudio', 'audio-lines'],
    docs: ['Documentos', 'file-text'],
    sheets: ['Spritesheets', 'grid-2x2'],
  };
  const pictures = ['jpg', 'jpeg', 'png', 'webp'];
  const videos = ['mp4', 'mkv', 'avi', 'mov', 'webm'];
  const audio = ['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'wma'];
  const numeric = (key, label, min, max, value, unit = '') =>
    ({ key, label, min, max, value, unit, type: 'number' });
  const choice = (key, label, list, value = list[0]) =>
    ({ key, label, list, value, type: 'choice' });
  const width = numeric('width', 'Largura', 1, 16384, '', 'px');
  const quality = { ...numeric('quality', 'Qualidade', 1, 100, 80, '%'), type: 'range', formatKey: 'targetFormat' };
  const columns = numeric('columns', 'Colunas', 1, 256, '');
  const name = { key: 'outputName', type: 'name', label: 'Nome de saída', value: '' };
  const bitrate = numeric('bitrate', 'Taxa de bits', 32, 320, 192, 'kbps');
  const format = list => choice('targetFormat', 'Formato de saída', list);
  const pages = [
    choice('imageFormat', 'Formato de saída', ['png', 'jpg', 'webp']),
    numeric('dpi', 'Resolução', 36, 600, 150, 'dpi'),
    { ...quality, value: 90, formatKey: 'imageFormat' },
  ];
  const operation = (group, title, inputs, output, fields = [], presets = [], note = '') =>
    ({ group, title, inputs, output, fields, presets, note });

  const modes = {
    image: operation('images', 'Converter imagem', pictures, 'WebP, JPG, PNG',
      [format(['webp', 'jpg', 'png']), quality, width], [
        ['WebP otimizado', { targetFormat: 'webp', quality: 80 }],
        ['JPG em alta qualidade', { targetFormat: 'jpg', quality: 90 }],
        ['PNG sem perdas', { targetFormat: 'png' }],
      ]),
    'image-svg': operation('images', 'Imagem para SVG', pictures, 'SVG', [], [],
      'A imagem é incorporada ao SVG como bitmap. Os contornos não serão vetorizados.'),
    'image-pdf': operation('images', 'Imagens para PDF', pictures, 'PDF', [], [],
      'Um único PDF com uma página por imagem, na ordem da lista.'),
    'video-convert': operation('video', 'Converter vídeo', videos, 'MP4, WebM, MKV',
      [format(['mp4', 'webm', 'mkv']), width, { ...width, key: 'height', label: 'Altura' },
        numeric('crf', 'Compressão (CRF)', 0, 51, 23),
        { key: 'removeAudio', type: 'toggle', label: 'Remover áudio', value: false }], [
        ['MP4 · 720p', { targetFormat: 'mp4', width: 1280, height: 720, crf: 23 }],
        ['MP4 · 1080p', { targetFormat: 'mp4', width: 1920, height: 1080, crf: 23 }],
        ['WebM · 720p', { targetFormat: 'webm', width: 1280, height: 720, crf: 30 }],
      ], 'Um CRF menor preserva mais detalhes. Preencha só um lado para manter a proporção.'),
    'video-gif': operation('video', 'Vídeo para GIF', videos, 'GIF',
      [{ ...width, min: 100, value: 480 }, numeric('fps', 'Quadros por segundo', 1, 60, 12, 'fps')],
      [['Compacto · 480 px', { width: 480, fps: 12 }], ['HD · 720 px', { width: 720, fps: 15 }]]),
    'video-mp3': operation('video', 'Extrair áudio do vídeo', videos, 'MP3', [bitrate]),
    'audio-convert': operation('audio', 'Converter áudio', audio, 'MP3, WAV, FLAC, OGG, AAC, M4A',
      [format(['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a']), { ...bitrate, formatKey: 'targetFormat' }],
      [['MP3 · 128 kbps', { targetFormat: 'mp3', bitrate: 128 }],
        ['MP3 · 320 kbps', { targetFormat: 'mp3', bitrate: 320 }],
        ['OGG · 160 kbps', { targetFormat: 'ogg', bitrate: 160 }]]),
    'pdf-image': operation('docs', 'PDF para imagens', ['pdf'], 'PNG, JPG, WebP', pages, [], 'Uma imagem por página.'),
    'pdf-docx': operation('docs', 'PDF para Word', ['pdf'], 'DOCX', [], [],
      'O layout pode mudar. Documentos digitalizados continuam como imagens, sem reconhecimento de texto.'),
    'docx-pdf': operation('docs', 'Word para PDF', ['docx'], 'PDF'),
    'pptx-pdf': operation('docs', 'PowerPoint para PDF', ['pptx'], 'PDF'),
    'pptx-image': operation('docs', 'Slides para imagens', ['pptx'], 'PNG, JPG, WebP', pages),
    'xlsx-pdf': operation('docs', 'Excel para PDF', ['xlsx'], 'PDF'),
    'xlsx-image': operation('docs', 'Excel para imagens', ['xlsx'], 'PNG, JPG, WebP', pages),
    spritesheet: operation('sheets', 'Imagens para spritesheet', pictures, 'PNG + JSON',
      [columns, name], [['8 colunas', { columns: 8 }]], 'Use imagens do mesmo tamanho na ordem da animação.'),
    'video-spritesheet': operation('sheets', 'Vídeo para spritesheet', videos, 'PNG + JSON',
      [{ ...width, min: 32, value: 480 }, numeric('frameCount', 'Limite de quadros', 1, 2048, 16), columns, name],
      [16, 32, 64, 128, 256, 512, 1024, 2048].map(n => [`Até ${n} quadros`, { frameCount: n }]),
      'Usa os primeiros quadros do vídeo até o limite escolhido.'),
    'spritesheet-video': operation('sheets', 'Spritesheet para vídeo', ['png', 'webp'], 'MP4',
      [numeric('fps', 'Quadros por segundo', 1, 120, '', 'fps')], [],
      'Para recuperar a grade e a velocidade originais, mantenha o JSON ao lado da imagem.'),
  };

  const grouped = kind => ['image-pdf', 'spritesheet'].includes(kind);
  const extensions = [...new Set(Object.values(modes).flatMap(mode => mode.inputs))];
  function extension(file) {
    if (typeof file !== 'string') return '';
    const base = file.split(/[\\/]/).pop();
    const dot = base.lastIndexOf('.');
    return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
  }
  const accepts = (kind, file) => Object.hasOwn(modes, kind) && modes[kind].inputs.includes(extension(file));
  const compatible = files => Object.keys(modes).filter(kind => files.every(p => accepts(kind, p)));
  const label = value => ({ webp: 'WebP', webm: 'WebM' })[value] || value.toUpperCase();
  const defaults = kind => Object.fromEntries(modes[kind].fields.map(f => [f.key, f.value]));
  function visible(field, values) {
    if (!field.formatKey) return true;
    const output = values[field.formatKey];
    if (field.key === 'bitrate') return !['wav', 'flac'].includes(output);
    if (field.key === 'quality') return output !== 'png';
    return true;
  }

  function optionsFor(kind, source = {}) {
    if (!Object.hasOwn(modes, kind)) throw new Error('Escolha uma conversão disponível.');
    const values = { ...defaults(kind), ...source };
    const options = {};
    for (const field of modes[kind].fields) {
      if (!visible(field, values)) continue;
      let value = values[field.key];
      if (field.type === 'toggle') value = value === true;
      else if (field.type === 'name') {
        value = String(value ?? '').trim();
        if (!value) continue;
        if (value.length > 110 || /[\\/:*?"<>|\x00-\x1f]|[.]$|^(con|nul|prn|aux|com\d|lpt\d)(\.|$)/i.test(value))
          throw new Error('Use um nome de arquivo válido, sem caminho ou caracteres especiais.');
      } else if (field.type === 'choice') {
        if (!field.list.includes(value)) throw new Error('Formato de saída inválido.');
      } else {
        if (value === '' && field.value === '') continue;
        if (typeof value === 'string' && field.key === 'bitrate') value = value.replace(/k$/, '');
        const number = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
        if (!Number.isInteger(number) || number < field.min || number > field.max)
          throw new Error(`${field.label} deve estar entre ${field.min} e ${field.max}.`);
        if (kind === 'video-convert' && ['mp4', 'mkv'].includes(values.targetFormat) &&
            ['width', 'height'].includes(field.key) && number % 2 !== 0)
          throw new Error('Para vídeo H.264, escolha valores pares de largura e altura.');
        value = field.key === 'bitrate' ? `${number}k` : number;
      }
      options[field.key] = value;
    }
    return options;
  }
  const catalog = { categories, modes, grouped, extensions, extension, accepts, compatible,
    label, defaults, visible, optionsFor };
  if (typeof module !== 'undefined') module.exports = catalog;
  else root.ConverterCatalog = catalog;
})(globalThis);
