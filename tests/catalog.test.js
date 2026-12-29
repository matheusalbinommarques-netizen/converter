const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  categories, modes, extensions, extension, accepts, compatible, grouped,
  defaults, visible, optionsFor,
} = require('../ui/catalog');

const kinds = Object.keys(modes);
const pages = ['pdf-image', 'pptx-image', 'xlsx-image'];
const field = (kind, key) => modes[kind].fields.find(f => f.key === key);

test('o catálogo e a fila oferecem as mesmas 26 operações', t => {
  // Isola o logger da fila e a alteração de PATH do serviço de PDF.
  const logger = require.resolve('../infra/logger');
  const queue = require.resolve('../core/queueManager');
  const savedPath = process.env.PATH;
  const cached = [logger, queue].map(key => [key, require.cache[key]]);
  t.after(() => {
    process.env.PATH = savedPath;
    for (const [key, original] of cached) {
      if (original) require.cache[key] = original;
      else delete require.cache[key];
    }
  });
  require.cache[logger] = { exports: {} };
  const { supportedKinds } = require('../core/queueManager');
  assert.equal(kinds.length, 26);
  assert.deepEqual(new Set(supportedKinds), new Set(kinds));
  assert.deepEqual(kinds.filter(grouped).sort(), ['atlas', 'image-pdf', 'pdf-organize', 'spritesheet']);
  assert.deepEqual(new Set(kinds.map(k => modes[k].group)), new Set(Object.keys(categories)));
});

test('cada extensão do seletor leva apenas às operações compatíveis', () => {
  const photos = ['image', 'image-svg', 'image-pdf', 'spritesheet','pixel-art','atlas','icons','trace'];
  const inputs = [
    [['png', 'webp'], [...photos, 'spritesheet-video']],
    [['jpg', 'jpeg'], photos],
    [['mp4', 'mov', 'avi', 'webm', 'mkv'], ['video-gif', 'video-mp3', 'video-convert', 'video-spritesheet']],
    [['wav', 'ogg', 'mp3', 'flac', 'aac', 'm4a', 'wma'], ['audio-convert']],
    [['gif'],['gif-sheet','gif-frames']],
    [['pdf'], ['ocr','pdf-docx', 'pdf-image', 'pdf-compress', 'pdf-organize']],
    [['docx'], ['docx-pdf']],
    [['pptx'], ['pptx-image', 'pptx-pdf']],
    [['xlsx'], ['xlsx-image', 'xlsx-pdf']],
  ];
  assert.deepEqual([...extensions].sort(), inputs.flatMap(([exts]) => exts).sort());
  for (const [exts, expected] of inputs) {
    for (const ext of exts) {
      const file = 'D:\\lote.1\\Versão.final.' + ext.toUpperCase();
      assert.equal(extension(file), ext);
      assert.deepEqual(new Set(compatible([file])), new Set(expected), ext);
    }
  }
});

test('trocar a operação revalida todos os arquivos do lote', () => {
  const files = ['foto.png', 'capa.JPG'];
  assert.ok(compatible(files).includes('image-pdf'));
  assert.ok(!compatible(files).includes('spritesheet-video'));
  assert.ok(!accepts('docx-pdf', files[0]));
  assert.deepEqual(compatible([...files, 'ata.docx']), []);
  assert.deepEqual(compatible(['série.mp4', 'faixa.wav']), []);
  assert.deepEqual(compatible(['foto.png.txt']), []);
  for (const file of ['png', '.png', 'lote.1/sem-extensão', 'capa.', null]) {
    assert.deepEqual(compatible([file]), []);
  }
  assert.equal(accepts('constructor', 'foto.png'), false);
});

test('os perfis e valores iniciais podem ser validados novamente no processo principal', () => {
  let count = 0;
  for (const [kind, mode] of Object.entries(modes)) {
    const initial = defaults(kind);
    assert.equal(Object.keys(initial).length, mode.fields.length, kind);
    const base = optionsFor(kind);
    assert.deepEqual(optionsFor(kind, initial), base, kind);
    for (const [label, preset] of mode.presets) {
      count++;
      const result = optionsFor(kind, { ...initial, ...preset });
      for (const [key, value] of Object.entries(preset)) {
        assert.equal(result[key], key === 'bitrate' ? value + 'k' : value, kind + ' / ' + label);
      }
      assert.deepEqual(optionsFor(kind, result), result, label);
      assert.deepEqual(defaults(kind), initial, kind);
    }
  }
  assert.equal(count, 22);
  const hd = modes['video-gif'].presets.find(([, values]) => values.width === 720);
  assert.deepEqual(optionsFor('video-gif', hd[1]), { width: 720, fps: 15 });
});

test('a fila recebe apenas ajustes que se aplicam ao formato selecionado', () => {
  const values = { targetFormat: 'png', quality: 999, width: '256', outputDir: 'pasta antiga' };
  assert.equal(visible(field('image', 'quality'), values), false);
  assert.deepEqual(optionsFor('image', values), { targetFormat: 'png', width: 256 });
  for (const kind of ['image-svg', 'image-pdf', 'docx-pdf', 'pdf-docx', 'pptx-pdf', 'xlsx-pdf']) {
    assert.deepEqual(modes[kind].fields, []);
    assert.deepEqual(optionsFor(kind, values), {});
  }
  for (const targetFormat of ['wav', 'flac']) {
    const audio = { targetFormat, bitrate: 'fora do intervalo' };
    assert.equal(visible(field('audio-convert', 'bitrate'), audio), false);
    assert.deepEqual(optionsFor('audio-convert', audio), { targetFormat });
  }
  assert.deepEqual(optionsFor('video-mp3', { targetFormat: 'wav', bitrate: '128' }), { bitrate: '128k' });
});

test('ao exportar páginas, só o formato das páginas controla a qualidade', () => {
  for (const kind of pages) {
    assert.deepEqual(optionsFor(kind, { targetFormat: 'webp', imageFormat: 'png', quality: 80 }),
      { imageFormat: 'png', dpi: 150 });
    for (const imageFormat of ['jpg', 'webp']) {
      const changed = { targetFormat: 'png', imageFormat, quality: '80', dpi: '300' };
      assert.deepEqual(optionsFor(kind, changed), { imageFormat, dpi: 300, quality: 80 });
    }
  }
});

test('converte valores do formulário, preserva zero e booleanos e omite campos opcionais vazios', () => {
  assert.deepEqual(optionsFor('video-convert', { height: '720', crf: '0', removeAudio: true }),
    { targetFormat: 'mp4', height: 720, crf: 0, removeAudio: true });
  assert.deepEqual(optionsFor('video-spritesheet', { frameCount: '2048', outputName: '  Ação 2  ' }),
    { width: 480, frameCount: 2048, outputName: 'Ação 2' });
  assert.deepEqual(optionsFor('spritesheet-video', { fps: '' }), {});
  assert.deepEqual(optionsFor('spritesheet', { columns: '8', outputName: '  ' }), { columns: 8 });
  assert.deepEqual(optionsFor('audio-convert', { targetFormat: 'aac', bitrate: '192k' }),
    { targetFormat: 'aac', bitrate: '192k' });
});

test('recusa operações e formatos fora da lista ou incompatíveis após uma troca', () => {
  for (const kind of ['constructor', '__proto__', 'zip', '']) {
    assert.throws(() => optionsFor(kind), /conversão/);
  }
  for (const [kind, values] of [
    ['image', { targetFormat: 'mp4' }],
    ['audio-convert', { targetFormat: 'webp' }],
    ['video-convert', { targetFormat: 'mov' }],
    ['pdf-image', { imageFormat: 'pdf' }],
  ]) assert.throws(() => optionsFor(kind, values), /formato/i);
});

test('limita os números e recusa valores incompletos, fracionários ou fora da faixa', () => {
  for (const [kind, key, bad] of [
    ['image', 'quality', [0, 101, '', 1.1]],
    ['image', 'width', [-1, 0, 16385, '640px']],
    ['video-gif', 'width', [99]],
    ['video-gif', 'fps', [0, 61, NaN, Infinity]],
    ['video-convert', 'crf', [-1, 52, ' ', null, false, []]],
    ['video-mp3', 'bitrate', ['31k', 321, '128kbps']],
    ['xlsx-image', 'dpi', [35, 601]],
    ['video-spritesheet', 'frameCount', [0, 2049]],
    ['spritesheet', 'columns', [0, 257]],
    ['spritesheet-video', 'fps', [0, 121]],
  ]) {
    for (const value of bad) {
      assert.throws(() => optionsFor(kind, { [key]: value }), Error, kind + ' / ' + key + ' / ' + value);
    }
  }
});

test('H.264 recusa lados ímpares antes de enfileirar, WebM aceita', () => {
  for (const targetFormat of ['mp4', 'mkv']) {
    for (const key of ['width', 'height']) {
      assert.throws(() => optionsFor('video-convert', { targetFormat, [key]: '111' }), /par/i);
    }
  }
  assert.equal(optionsFor('video-convert', { targetFormat: 'webm', width: '111' }).width, 111);
});

test('os dois tipos de spritesheet rejeitam caminhos e nomes reservados no Windows', () => {
  for (const kind of ['spritesheet', 'video-spritesheet']) {
    for (const outputName of ['..', '../arte', 'sub\\arte', 'a:b', 'capa.', 'LPT1', 'NUL.txt', 'x'.repeat(111)]) {
      assert.throws(() => optionsFor(kind, { outputName }), /nome/i);
    }
  }
});

test('cada operação declara executor, destino e campos válidos em todos os perfis', () => {
  for (const [kind,mode] of Object.entries(modes)) {
    assert.equal(typeof mode.load(), 'function', kind);
    assert.ok(mode.engine && mode.folder && mode.output && mode.inputs.length);
    const keys = new Set(mode.fields.map(f=>f.key));
    assert.equal(keys.size, mode.fields.length);
    for (const field of mode.fields) if (field.formatKey) assert.ok(keys.has(field.formatKey));
    for (const [,options] of mode.presets) for (const key of Object.keys(options)) assert.ok(keys.has(key),kind+' '+key);
  }
});

test('contratos TypeScript acompanham as operações e os canais reais do aplicativo',()=>{
  const ts=require('typescript');
  const fs=require('node:fs');
  const path=require('node:path');
  const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
  const source=ts.createSourceFile('converter.ts',read('contracts/converter.ts'),ts.ScriptTarget.Latest,true);
  const fields=name=>source.statements.find(n=>ts.isInterfaceDeclaration(n)&&n.name.text===name)
    .members.map(m=>m.name.text).sort();
  assert.deepEqual(fields('Options'),[...kinds].sort());
  const handlers=[...read('main.js').matchAll(/handle\('([^']+)'/g)].map(m=>m[1]);
  const calls=[...read('preload.js').matchAll(/invoke\('([^']+)'/g)].map(m=>m[1]);
  assert.deepEqual(handlers.sort(),calls.sort());
  assert.deepEqual(fields('Channels'),calls.filter(key=>!['files-dropped','explorer-ready'].includes(key)));
});
