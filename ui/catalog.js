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
  const timeFields=['startSec','endSec'].map((key,i)=>({...numeric(key,i?'Fim':'Início',0,604800,'','s'),time:true}));
  const trim={key:'trim',label:'Recortar bordas transparentes',type:'toggle',value:true};
  const operation = (execution, group, title, inputs, output, fields = [], presets = [], note = '') =>
    ({ grouped:false, ...execution, group, title, inputs, output, fields, presets, note });

  const modes = {
    image: operation({ isolated:true, engine:'Sharp', folder:'Imagens convertidas',
      load: () => require('../core/conversionService').convertImageWithOptions },
      'images', 'Converter imagem', pictures, 'WebP, JPG, PNG',
      [format(['webp', 'jpg', 'png']), quality, width,
        numeric('targetKB','Tamanho máximo',1,1048576,'','KB'),
        numeric('minQuality','Qualidade mínima',1,100,40,'%'),
        numeric('minWidth','Largura mínima',1,16384,320,'px'),
        { key:'keepMetadata',type:'toggle',label:'Manter metadados',value:false },
        { key: 'background', label: 'Fundo das áreas transparentes', type: 'color', value: '#ffffff' }], [
        ['WebP otimizado', { targetFormat: 'webp', quality: 80 }],
        ['JPG em alta qualidade', { targetFormat: 'jpg', quality: 90 }],
        ['PNG sem perdas', { targetFormat: 'png' }],
        ['Otimizar para web',{targetFormat:'webp',quality:85,targetKB:500,minQuality:45,minWidth:640}],
      ]),
    'image-svg': operation({ isolated:true, engine:'Sharp', folder:'Imagens convertidas',
      load: () => require('../core/imageVectorService').rasterToSvg },
      'images', 'Imagem para SVG', pictures, 'SVG', [], [],
      'A imagem é incorporada ao SVG como bitmap. Os contornos não serão vetorizados.'),
    'image-pdf': operation({ isolated:true, engine:'Sharp + pdf-lib', folder:'PDFs criados', grouped:true,
      load: () => require('../core/pdfConversionService').imagesToPdf },
      'images', 'Imagens para PDF', pictures, 'PDF', [], [],
      'Um único PDF com uma página por imagem, na ordem da lista.'),
    'video-convert': operation({ engine:'FFmpeg', folder:'Videos e audios criados',
      load: () => require('../core/videoConversionService').transcodeVideo },
      'video', 'Converter vídeo', videos, 'MP4, WebM, MKV',
      [format(['mp4', 'webm', 'mkv']), width, { ...width, key: 'height', label: 'Altura' },
        ...timeFields,
        {key:'gpu',type:'toggle',label:'Tentar GPU para H.264',value:false},
        numeric('targetMB','Tamanho máximo',1,102400,'','MB'),
        numeric('crf', 'Compressão (CRF)', 0, 51, 23),
        { key: 'removeAudio', type: 'toggle', label: 'Remover áudio', value: false }], [
        ['MP4 · 720p', { targetFormat: 'mp4', width: 1280, height: 720, crf: 23 }],
        ['MP4 · 1080p', { targetFormat: 'mp4', width: 1920, height: 1080, crf: 23 }],
        ['WebM · 720p', { targetFormat: 'webm', width: 1280, height: 720, crf: 30 }],
      ], 'Um CRF menor preserva mais detalhes. Preencha só um lado para manter a proporção.'),
    'video-gif': operation({ engine:'FFmpeg', folder:'Gifs criados',
      load: () => require('../core/gifConversionService').videoToGif },
      'video', 'Vídeo para GIF', videos, 'GIF',
      [{ ...width, min: 100, value: 480 }, numeric('fps', 'Quadros por segundo', 1, 60, 12, 'fps'),...timeFields],
      [['Compacto · 480 px', { width: 480, fps: 12 }], ['HD · 720 px', { width: 720, fps: 15 }]]),
    'video-mp3': operation({ engine:'FFmpeg', folder:'Videos e audios criados',
      load: () => require('../core/videoConversionService').extractAudioAsMp3 },
      'video', 'Extrair áudio do vídeo', videos, 'MP3', [bitrate,...timeFields]),
    'audio-convert': operation({ engine:'FFmpeg', folder:'Videos e audios criados',
      load: () => require('../core/videoConversionService').convertAudioFormat },
      'audio', 'Converter áudio', audio, 'MP3, WAV, FLAC, OGG, AAC, M4A',
      [format(['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a']), { ...bitrate, formatKey: 'targetFormat' },...timeFields],
      [['MP3 · 128 kbps', { targetFormat: 'mp3', bitrate: 128 }],
        ['MP3 · 320 kbps', { targetFormat: 'mp3', bitrate: 320 }],
        ['OGG · 160 kbps', { targetFormat: 'ogg', bitrate: 160 }]]),
    'pdf-organize': operation({ isolated:true, engine:'pdf-lib',folder:'PDFs criados',grouped:true,
      load:()=>require('../core/pdfTools').organize },
      'docs','Organizar PDFs',['pdf'],'PDF',[],[],'Combine documentos ou extraia um intervalo. Arraste as páginas ou use as setas.'),
    'pdf-compress': operation({engine:'Ghostscript',folder:'PDFs criados',
      load:()=>require('../core/pdfTools').compress },
      'docs','Reduzir PDF',['pdf'],'PDF',[numeric('targetKB','Tamanho máximo',1,1048576,'','KB')],[
        ['Enviar por e-mail',{targetKB:5120}]],'As imagens podem perder nitidez. O texto continua pesquisável. Confira o tamanho ao terminar.'),
    'pdf-image': operation({ engine:'Ghostscript', folder:'Imagens convertidas', paged:true,
      load: () => require('../core/pdfConversionService').pdfToImages },
      'docs', 'PDF para imagens', ['pdf'], 'PNG, JPG, WebP', pages, [], 'Uma imagem por página.'),
    'pdf-docx': operation({ engine:'LibreOffice', folder:'DOCX criados',
      load: () => require('../core/docConversionService').pdfToDocx },
      'docs', 'PDF para Word', ['pdf'], 'DOCX', [], [],
      'O layout pode mudar. Documentos digitalizados continuam como imagens, sem reconhecimento de texto.'),
    'docx-pdf': operation({ engine:'LibreOffice', folder:'PDFs criados',
      load: () => require('../core/docConversionService').docxToPdf },
      'docs', 'Word para PDF', ['docx'], 'PDF'),
    'pptx-pdf': operation({ engine:'LibreOffice', folder:'PDFs criados',
      load: () => require('../core/docConversionService').pptxToPdf },
      'docs', 'PowerPoint para PDF', ['pptx'], 'PDF'),
    'pptx-image': operation({ engine:'LibreOffice + Ghostscript', folder:'Imagens convertidas', paged:true,
      load: () => require('../core/docConversionService').pptxToImages },
      'docs', 'Slides para imagens', ['pptx'], 'PNG, JPG, WebP', pages),
    'xlsx-pdf': operation({ engine:'LibreOffice', folder:'PDFs criados',
      load: () => require('../core/docConversionService').xlsxToPdf },
      'docs', 'Excel para PDF', ['xlsx'], 'PDF'),
    'xlsx-image': operation({ engine:'LibreOffice + Ghostscript', folder:'Imagens convertidas', paged:true,
      load: () => require('../core/docConversionService').xlsxToImages },
      'docs', 'Excel para imagens', ['xlsx'], 'PNG, JPG, WebP', pages),
    spritesheet: operation({ isolated:true, engine:'Sharp', folder:'Spritesheets criados', grouped:true,
      load: () => require('../core/spriteService').buildSpritesheetFromImages },
      'sheets', 'Imagens para spritesheet', pictures, 'PNG + JSON',
      [columns, name], [['8 colunas', { columns: 8 }]], 'Use imagens do mesmo tamanho na ordem da animação.'),
    'video-spritesheet': operation({ engine:'FFmpeg', folder:'Spritesheets criados',
      load: () => require('../core/videoSpritesheetService').videoToSpritesheet },
      'sheets', 'Vídeo para spritesheet', videos, 'PNG + JSON',
      [{ ...width, min: 32, value: 480 }, numeric('frameCount', 'Limite de quadros', 1, 2048, 16), columns, name],
      [16, 32, 64, 128, 256, 512, 1024, 2048].map(n => [`Até ${n} quadros`, { frameCount: n }]),
      'Usa os primeiros quadros do vídeo até o limite escolhido.'),
    'gif-sheet': operation({isolated:true,engine:'Sharp',folder:'Spritesheets criados',
      load:()=>require('../core/creatorTools').gifSheet},'sheets','GIF para spritesheet',['gif'],'PNG + JSON',[columns],[],
      'O JSON guarda a duração de cada quadro em milissegundos.'),
    'gif-frames': operation({isolated:true,engine:'Sharp',folder:'Quadros',paged:true,
      load:()=>require('../core/creatorTools').gifFrames},'sheets','Exportar quadros de GIF',['gif'],'PNG'),
    'pixel-art': operation({isolated:true,engine:'Sharp',folder:'Pixel art',
      load:()=>require('../core/creatorTools').pixel},'sheets','Ampliar pixel art',pictures,'PNG + JSON',
      [numeric('scale','Escala inteira',1,32,2,'×'),trim],[],'Sem suavização. O JSON registra a origem do recorte na imagem ampliada.'),
    'atlas': operation({isolated:true,engine:'Sharp',grouped:true,folder:'Atlas',
      load:()=>require('../core/creatorTools').atlas},'sheets','Criar atlas de texturas',pictures,'PNG + JSON',
      [numeric('spacing','Espaçamento',0,128,2,'px'),trim],[],'Atlas para Phaser com nomes, coordenadas e deslocamentos.'),
    'icons': operation({isolated:true,engine:'Sharp',folder:'Ícones',paged:true,
      load:()=>require('../core/creatorTools').icons},'images','Gerar ICO e favicons',pictures,'ICO + PNG',[],[],
      'Um ICO de 16 a 256 px e dez PNGs de 16 a 512 px.'),
    'trace': operation({isolated:true,engine:'Sharp + contornos',folder:'Vetores',
      load:()=>require('../core/trace').exportSvg},'images','Vetorizar contornos',pictures,'SVG',
      [numeric('detail','Detalhe',16,512,256,'px'),numeric('threshold','Limiar de brilho',1,254,160),
      {key:'invert',label:'Traçar áreas claras',type:'toggle',value:false}],[],'Caminhos monocromáticos editáveis para logotipos com alto contraste.'),
    'ocr': operation({engine:'Ghostscript + Tesseract',folder:'PDFs pesquisáveis',
      load:()=>require('../core/ocr').recognize},'docs','Reconhecer texto em português',['pdf'],'PDF',
      [numeric('dpi','Resolução do OCR',100,400,200,'dpi')],[],'OCR offline para páginas digitalizadas. Revise o texto reconhecido.'),
    'spritesheet-video': operation({ engine:'FFmpeg', folder:'Videos e audios criados',
      load: () => require('../core/spritesheetToVideoService').spritesheetToVideo },
      'sheets', 'Spritesheet para vídeo', ['png', 'webp'], 'MP4',
      [numeric('columns', 'Colunas', 1, 65535, ''), numeric('rows', 'Linhas', 1, 65535, ''),
       numeric('frameWidth', 'Largura', 1, 65535, '', 'px'), numeric('frameHeight', 'Altura', 1, 65535, '', 'px'),
       numeric('frameCount', 'Quadros usados', 1, 268435456, ''),
       numeric('fps', 'Quadros por segundo', 1, 120, '', 'fps')], [],
      'Use a quantidade de quadros para excluir células vazias no fim da folha.'),
  };

  const grouped = kind => modes[kind]?.grouped === true;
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
    if (field.key==='targetKB' && values.targetFormat==='png') return false;
    if (['minQuality','minWidth'].includes(field.key)) return !!values.targetKB && values.targetFormat!=='png';
    if(field.key==='crf' && values.targetMB) return false;
    if (field.type === 'color') return values.targetFormat === 'jpg';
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
      if (field.time) {
        if(value==='') continue;
        if(!/^\d+(\.\d{1,3})?$/.test(String(value)) || Number(value)>field.max)
          throw Error('Informe os tempos em segundos, com até três casas decimais.');
        value=Number(value);
      } else if (field.type === 'toggle') value = value === true;
      else if (field.type === 'color') {
        if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value))
          throw new Error('Escolha uma cor de fundo válida.');
        value = value.toLowerCase();
      } else if (field.type === 'name') {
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
      if (['gpu','keepMetadata'].includes(field.key) && !value) continue;
      options[field.key] = value;
    }
    if(options.endSec!=null && options.endSec<=(options.startSec||0)) throw Error('O fim deve ser posterior ao início.');
    if (options.minQuality>options.quality || (options.width && options.minWidth>options.width))
      throw Error('Os limites mínimos não podem ultrapassar a qualidade ou largura escolhida.');
    return options;
  }
  const catalog = { categories, modes, grouped, extensions, extension, accepts, compatible,
    label, defaults, visible, optionsFor };
  if (typeof module !== 'undefined') module.exports = catalog;
  else root.ConverterCatalog = catalog;
})(globalThis);
