const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { execFileSync } = require('node:child_process');
const sharp = require('sharp');

const { runWithStagedOutputs, getSubfolderNameForKind } = require('../infra/outputService');
const { resolveFfmpegPath } = require('../infra/binaryPaths');

function scratch(t) {
  const parent = path.resolve(os.tmpdir());
  const home = fs.mkdtempSync(path.join(parent, 'uc-output-test-'));
  t.mock.method(os, 'homedir', () => home);
  t.after(() => {
    assert.equal(path.dirname(home), parent);
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 3 });
  });
  return home;
}

test('fila preserva os homônimos e usa a pasta automática quando o destino está em branco', async (t) => {
  const home = scratch(t);
  const outputDir = path.join(home, 'Saídas escolhidas');
  assert.equal(getSubfolderNameForKind('image'), 'Imagens convertidas');
  assert.deepEqual(fs.readdirSync(home), []);

  // O logger calcula o diretório ao carregar. Importá-lo só depois de isolar o perfil.
  const logger = require('../infra/logger');
  t.mock.method(logger, 'info', () => {});
  const { QueueManager } = require('../core/queueManager');
  const { createTask } = require('../core/taskTypes');
  const queue = new QueueManager();
  const tasks = [];
  for (const color of ['red', 'blue']) {
    const input = path.join(home, color, 'foto.png');
    fs.mkdirSync(path.dirname(input));
    await sharp({ create: { width: 16, height: 16, channels: 3, background: color } })
      .png().toFile(input);
    tasks.push(createTask({ kind: 'image', inputPaths: [input], options: { targetFormat: 'png', outputDir } }));
  }
  const automatic = createTask({ kind: 'image', inputPaths: tasks[0].inputPaths, options: { targetFormat: 'png' } });
  const idle = once(queue, 'idle');
  for (const task of [...tasks, automatic]) queue.addTask(task);
  await idle;
  assert.deepEqual(queue.queue.map((task) => task.status), ['completed', 'completed', 'completed']);
  assert.deepEqual(tasks.flatMap((task) => task.resultPaths), [
    path.join(outputDir, 'foto.png'), path.join(outputDir, 'foto (2).png'),
  ]);
  assert.equal(automatic.resultPaths[0], path.join(home, 'Downloads', 'Mídias convertidas', 'Imagens convertidas', 'foto.png'));
  const pixel = async (task) => [...(await sharp(task.resultPaths[0]).raw().toBuffer()).subarray(0, 3)];
  assert.deepEqual(await pixel(tasks[0]), [255, 0, 0]);
  assert.deepEqual(await pixel(tasks[1]), [0, 0, 255]);
});

test('falha depois de gravar o temporário preserva o destino e descarta o incompleto', async (t) => {
  const outputDir = scratch(t);
  const previous = path.join(outputDir, 'filme.mp4');
  fs.writeFileSync(previous, 'anterior');
  await assert.rejects(runWithStagedOutputs('video-convert', { outputDir }, async (staged) => {
    fs.writeFileSync(path.join(staged.outputDir, 'filme.mp4'), 'incompleto');
    throw new Error('disco cheio');
  }), /disco cheio/);
  assert.equal(fs.readFileSync(previous, 'utf8'), 'anterior');
  assert.deepEqual(fs.readdirSync(outputDir), ['filme.mp4']);
});

test('em volume sem suporte a links a cópia também é exclusiva', async (t) => {
  const outputDir = scratch(t);
  const previous = path.join(outputDir, 'foto.png');
  fs.writeFileSync(previous, 'anterior');
  t.mock.method(fs.promises, 'link', async () => {
    throw Object.assign(new Error('sem suporte'), { code: 'ENOTSUP' });
  });
  const [result] = await runWithStagedOutputs('image', { outputDir }, async (staged) => {
    const file = path.join(staged.outputDir, 'foto.png');
    fs.writeFileSync(file, 'nova');
    return [file];
  });
  assert.equal(result, path.join(outputDir, 'foto (2).png'));
  assert.equal(fs.readFileSync(previous, 'utf8'), 'anterior');
  assert.equal(fs.readFileSync(result, 'utf8'), 'nova');
});

test('a fila recusa nomes fora da pasta, resultados externos e arquivos vazios', async (t) => {
  const outputDir = scratch(t);
  const previous = path.join(outputDir, 'anterior.pdf');
  fs.writeFileSync(previous, 'original');
  await assert.rejects(runWithStagedOutputs('image-pdf', { outputDir, outputName: '../saida' }, () => {
    assert.fail('O conversor não deveria ser chamado.');
  }), /nome de arquivo válido/);
  await assert.rejects(runWithStagedOutputs('image-pdf', { outputDir }, () => [previous]), /inesperada/);
  await assert.rejects(runWithStagedOutputs('image-pdf', { outputDir }, (staged) => {
    const file = path.join(staged.outputDir, 'vazio.pdf');
    fs.writeFileSync(file, '');
    return [file];
  }), /vazio/);
  assert.deepEqual(fs.readdirSync(outputDir), ['anterior.pdf']);
  assert.equal(fs.readFileSync(previous, 'utf8'), 'original');
});

test('pares PNG e JSON concorrem pelo mesmo sufixo e preservam o JSON anterior', async (t) => {
  const outputDir = scratch(t);
  const previous = path.join(outputDir, 'sprites.json');
  fs.writeFileSync(previous, 'anterior');
  const build = (content) => runWithStagedOutputs('spritesheet', { outputDir }, async (staged) =>
    ['png', 'json'].map((ext) => {
      const file = path.join(staged.outputDir, 'sprites.' + ext);
      fs.writeFileSync(file, content);
      return file;
    })
  );
  const pairs = await Promise.all([build('A'), build('B')]);
  assert.equal(fs.readFileSync(previous, 'utf8'), 'anterior');
  assert.equal(fs.existsSync(path.join(outputDir, 'sprites.png')), false);
  assert.deepEqual(pairs.map(([sheet]) => path.parse(sheet).name).sort(), ['sprites (2)', 'sprites (3)']);
  for (const [i, [sheet, meta]] of pairs.entries()) {
    assert.equal(path.parse(sheet).name, path.parse(meta).name);
    for (const file of [sheet, meta]) assert.equal(fs.readFileSync(file, 'utf8'), ['A', 'B'][i]);
  }
});

test('duas exportações de páginas ficam em pastas independentes e mantêm a ordem', async (t) => {
  const outputDir = scratch(t);
  const render = () => runWithStagedOutputs('pdf-image', { outputDir }, async (staged) => {
    const folder = path.join(staged.outputDir, 'Livro');
    fs.mkdirSync(folder);
    return [1, 2].map((n) => {
      const file = path.join(folder, 'pagina-' + n + '.png');
      fs.writeFileSync(file, 'página ' + n);
      return file;
    });
  });
  for (const folder of ['Livro', 'Livro (2)']) {
    const pages = await render();
    assert.deepEqual(pages, [1, 2].map((n) => path.join(outputDir, folder, 'pagina-' + n + '.png')));
    assert.deepEqual(pages.map((file) => fs.readFileSync(file, 'utf8')), ['página 1', 'página 2']);
  }
});

test('LibreOffice com código zero e sem saída não move arquivo vizinho nem reutiliza resultado antigo', async (t) => {
  const home = scratch(t);
  const input = path.join(home, 'carta.docx');
  const sibling = path.join(home, 'carta.pdf');
  const outputDir = path.join(home, 'resultados');
  fs.mkdirSync(outputDir);
  const previous = path.join(outputDir, 'carta.pdf');
  fs.writeFileSync(input, Buffer.alloc(8192));
  fs.writeFileSync(sibling, 'vizinho');
  t.mock.method(os, 'tmpdir', () => home);
  // O motor é simulado. O serviço de conversão e o sistema de arquivos são reais.
  const runner = require('../infra/processRunner');
  const key = require.resolve('../core/docConversionService');
  const cached = require.cache[key];
  delete require.cache[key];
  t.after(() => {
    if (cached) require.cache[key] = cached;
    else delete require.cache[key];
  });
  t.mock.method(runner, 'runProcess', async () => 'Error: source file could not be loaded');
  const { docxToPdf } = require('../core/docConversionService');
  await assert.rejects(docxToPdf(input, { outputDir }), /não gerou/);
  assert.equal(fs.readFileSync(sibling, 'utf8'), 'vizinho');
  fs.writeFileSync(previous, 'resultado antigo');
  await assert.rejects(docxToPdf(input, { outputDir }), /não gerou/);
  assert.equal(fs.readFileSync(previous, 'utf8'), 'resultado antigo');
  assert.equal(fs.readFileSync(sibling, 'utf8'), 'vizinho');
  assert.deepEqual(fs.readdirSync(outputDir), ['carta.pdf']);
});

test('limite de quadros e FPS funcionam nos dois sentidos sem tocar nas pastas anteriores', async (t) => {
  const outputDir = scratch(t);
  const { videoToSpritesheet } = require('../core/videoSpritesheetService');
  const { spritesheetToVideo } = require('../core/spritesheetToVideoService');
  const clip = path.join(outputDir, 'clip.mp4');
  execFileSync(resolveFfmpegPath(), [
    '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=64x64:r=24:d=1', '-c:v', 'libx264', clip,
  ], { windowsHide: true, timeout: 30000 });
  const old = [
    path.join(outputDir, 'clip_frames'),
    path.join(outputDir, 'fps-12', 'clip_sheet_rebuild_frames'),
    path.join(outputDir, 'fps-auto', 'clip_sheet_rebuild_frames'),
  ];
  for (const [i, dir] of old.entries()) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'controle.txt'), 'anterior');
    await sharp({ create: { width: 64, height: 64, channels: 3, background: 'blue' } })
      .png().toFile(path.join(dir, i === 0 ? 'frame-000025.png' : 'frame-000016.png'));
  }
  const sheet = await videoToSpritesheet(clip, { outputDir, frameCount: 16 });
  const json = JSON.parse(fs.readFileSync(sheet.metaPath, 'utf8'));
  assert.equal(json.frameCount, 16);
  assert.equal(json.videoFps, 24);
  for (const fps of [12, undefined]) {
    const folder = path.join(outputDir, 'fps-' + (fps ?? 'auto'));
    const { videoPath } = await spritesheetToVideo(sheet.sheetPath, { outputDir: folder, fps });
    const data = execFileSync(require('ffprobe-static').path, [
      '-v', 'error', '-show_entries', 'stream=nb_frames,r_frame_rate', '-of', 'json', videoPath,
    ], { windowsHide: true, encoding: 'utf8', timeout: 15000 });
    const stream = JSON.parse(data).streams[0];
    assert.equal(stream.nb_frames, '16');
    assert.equal(stream.r_frame_rate, (fps ?? 24) + '/1');
    assert.deepEqual(fs.readdirSync(folder).sort(), ['clip_sheet_rebuild.mp4', 'clip_sheet_rebuild_frames']);
  }
  for (const dir of old) assert.equal(fs.readFileSync(path.join(dir, 'controle.txt'), 'utf8'), 'anterior');
  assert.equal(fs.readdirSync(outputDir).some((item) => item.startsWith('.uc-')), false);
});

for (const code of ['EACCES','ENOSPC']) {
  test('falha simulada de publicação ' + code + ' desfaz o par incompleto e permite repetir', async t => {
    const outputDir = scratch(t);
    const original = fs.promises.link;
    const old = path.join(outputDir,'prévia 藍.png');
    fs.writeFileSync(old,'anterior');
    t.mock.method(fs.promises,'link',async (source,target)=>{
      if (target.endsWith('.json')) throw Object.assign(new Error(code),{code});
      return original(source,target);
    });
    const publish = () => runWithStagedOutputs('spritesheet',{outputDir}, async staged => {
      const files = ['png','json'].map(ext=>path.join(staged.outputDir,'prévia 藍.' + ext));
      for (const file of files) fs.writeFileSync(file,'novo');
      return files;
    });
    await assert.rejects(publish,{code});
    assert.deepEqual(fs.readdirSync(outputDir),[path.basename(old)]);
    assert.equal(fs.readFileSync(old,'utf8'),'anterior');
    fs.promises.link.mock.restore();
    assert.equal((await publish()).length,2);
    assert.equal(fs.readFileSync(old,'utf8'),'anterior');
  });
}
