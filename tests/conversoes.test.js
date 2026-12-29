const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const { convertImageWithOptions, convertPngToJpeg } = require('../core/conversionService');
const { buildSpritesheetFromImages } = require('../core/spriteService');
const { videoToGif } = require('../core/gifConversionService');
const { convertAudioFormat, extractAudioAsMp3, transcodeVideo } = require('../core/videoConversionService');
const { FFMPEG_EXE, resolveFfmpegPath } = require('../infra/binaryPaths');

function temporaryFolder(t) {
  const parent = path.resolve(os.tmpdir());
  const dir = fs.mkdtempSync(path.join(parent, 'converter-test-'));
  t.mock.method(os, 'homedir', () => dir);
  t.after(() => {
    assert.equal(path.dirname(dir), parent);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  });
  return dir;
}

test('presets por operação migram o formato antigo e descartam a pasta da tarefa', (t) => {
  const root = temporaryFolder(t);
  const config = require('../core/configService');
  assert.equal(config.CONFIG_DIR, path.join(root, '.converter'));
  assert.equal(config.getLastPreset('image'), null);
  fs.mkdirSync(config.CONFIG_DIR);
  fs.writeFileSync(config.CONFIG_FILE, JSON.stringify({
    version: 1,
    customOutputDir: 'preferência global',
    lastPreset: { kind: 'image', options: { width: 480, outputDir: 'pasta antiga' } },
  }));
  assert.deepEqual(config.getLastPreset('image'), { width: 480 });
  const options = { fps: 24, outputDir: 'pasta temporária', width: undefined };
  const preset = config.rememberLastPreset('video-gif', options);
  assert.deepEqual(preset, { kind: 'video-gif', options: { fps: 24 } });
  assert.equal(options.outputDir, 'pasta temporária');
  assert.deepEqual(config.getLastPreset('image'), { width: 480 });
  config.rememberLastPreset('image', { targetFormat: 'png' });
  assert.deepEqual(config.getLastPreset('video-gif'), { fps: 24 });
  assert.deepEqual(config.getLastPreset('image'), { targetFormat: 'png' });
  assert.equal(config.getLastPreset('constructor'), null);
  const raw = fs.readFileSync(config.CONFIG_FILE, 'utf8');
  assert.doesNotMatch(raw, /"outputDir"/);
  const saved = JSON.parse(raw);
  assert.equal(saved.customOutputDir, 'preferência global');
  assert.deepEqual(saved.lastPreset, { kind: 'image', options: { targetFormat: 'png' } });
  assert.equal(saved.lastPresets['video-gif'].fps, 24);
});

test('JPG compõe a transparência sobre branco ou a cor escolhida sem alterar PNG e WebP', async t => {
  const root = temporaryFolder(t);
  const outputDir = path.join(root, 'resultado');
  const input = path.join(root, 'marca.png');
  const { optionsFor } = require('../ui/catalog');
  await sharp({ create: { width: 64, height: 64, channels: 4, background: '#00000000' } })
    .composite([{ input: { create: { width: 32, height: 32, channels: 3, background: 'black' } } }])
    .png().toFile(input);
  assert.throws(() => optionsFor('image', { targetFormat: 'jpg', background: 'xxx' }), /cor/);
  for (const background of [undefined, '#00ff00']) {
    const options = optionsFor('image', { targetFormat: 'jpg', ...(background && { background }) });
    const jpg = await convertImageWithOptions(input, { ...options, outputDir });
    const pixels = await sharp(jpg).raw().toBuffer();
    assert.ok(pixels[1] > 245);
    assert.ok(background ? pixels[0] < 10 && pixels[2] < 10 : pixels[0] > 245 && pixels[2] > 245);
    const center = (32 * 64 + 32) * 3;
    assert.ok(pixels.subarray(center, center + 3).every(n => n < 10));
  }
  for (const targetFormat of ['png', 'webp']) {
    const options = optionsFor('image', { targetFormat, background: '#ff0000' });
    assert.equal(options.background, undefined);
    const file = await convertImageWithOptions(input, { ...options, outputDir });
    const alpha = await sharp(file).extractChannel('alpha').raw().toBuffer();
    assert.equal(alpha[0], 0);
    assert.equal(alpha[32 * 64 + 32], 255);
  }
});

test('PNG com qualidade 100 conserva todos os pixels de um gradiente de 4.096 cores', async (t) => {
  const root = temporaryFolder(t);
  const input = path.join(root, 'cores.png');
  const outputDir = path.join(root, 'Imagens convertidas');
  const pixels = Buffer.alloc(64 * 64 * 3);
  for (let i = 0; i < 64 * 64; i++) {
    pixels[i * 3] = (i % 64) * 4;
    pixels[i * 3 + 1] = Math.floor(i / 64) * 4;
    pixels[i * 3 + 2] = 77;
  }
  await sharp(pixels, { raw: { width: 64, height: 64, channels: 3 } }).png().toFile(input);
  const file = await convertImageWithOptions(input, { targetFormat: 'png', quality: 100, outputDir });
  assert.equal(path.dirname(file), outputDir);
  assert.ok(pixels.equals(await sharp(file).raw().toBuffer()));
});

test('a orientação EXIF é aplicada antes da largura final e também no JPEG legado', async (t) => {
  const root = temporaryFolder(t);
  const input = path.join(root, 'retrato.jpg');
  const outputDir = path.join(root, 'fotos');
  await sharp({ create: { width: 128, height: 64, channels: 3, background: 'blue' } })
    .withMetadata({ orientation: 6 }).jpeg().toFile(input);
  const resized = await convertImageWithOptions(input, { targetFormat: 'webp', width: 32, outputDir });
  const portrait = await convertPngToJpeg(input, outputDir);
  const small = await sharp(resized).metadata();
  const full = await sharp(portrait).metadata();
  assert.deepEqual([small.width, small.height], [32, 64]);
  assert.deepEqual([full.width, full.height], [64, 128]);
});

test('WebP para WebP preserva os quadros e os intervalos da animação', async (t) => {
  const root = temporaryFolder(t);
  const input = path.join(root, 'movimento.webp');
  const frames = Buffer.concat([Buffer.alloc(8 * 8 * 3), Buffer.alloc(8 * 8 * 3, 255)]);
  await sharp(frames, { raw: { width: 8, height: 16, channels: 3, pageHeight: 8 } })
    .webp({ delay: [60, 90] }).toFile(input);
  const file = await convertImageWithOptions(input, { targetFormat: 'webp', outputDir: path.join(root, 'saída') });
  const info = await sharp(file).metadata();
  assert.equal(info.pages, 2);
  assert.deepEqual(info.delay, [60, 90]);
});

test('spritesheet rejeita quadros ausentes ou desiguais e só expõe nomes no JSON', async (t) => {
  const root = temporaryFolder(t);
  const outputDir = path.join(root, 'animação');
  const first = path.join(root, 'a.png');
  const second = path.join(root, 'b.png');
  const create = (width) => sharp({ create: { width, height: 8, channels: 3, background: 'blue' } });
  await create(8).png().toFile(first);
  const build = () => buildSpritesheetFromImages([first, second], { outputDir, columns: 2 });
  await assert.rejects(build(), /não encontrada/);
  await create(16).png().toFile(second);
  await assert.rejects(build(), /8×8/);
  assert.deepEqual(fs.readdirSync(outputDir), []);
  await create(8).png().toFile(second);
  const result = await build();
  assert.equal(path.dirname(result.sheetPath), outputDir);
  assert.equal(path.dirname(result.metaPath), outputDir);
  const meta = JSON.parse(fs.readFileSync(result.metaPath, 'utf8'));
  assert.deepEqual(meta.frames.map((f) => f.source), ['a.png', 'b.png']);
  assert.deepEqual([meta.frameCount, meta.frameWidth, meta.frameHeight, meta.columns], [2, 8, 8, 2]);
});

function streams(file) {
  const args = ['-v', 'error', '-show_streams', '-of', 'json', file];
  return JSON.parse(execFileSync(require('ffprobe-static').path, args, {
    encoding: 'utf8', windowsHide: true, timeout: 15000,
  })).streams;
}

test('sem FFmpeg global, áudio, vídeo e GIF respeitam a pasta da tarefa e a escala H.264', async (t) => {
  const root = temporaryFolder(t);
  const savedPath = process.env.PATH;
  const override = process.env.FFMPEG_PATH;
  t.after(() => {
    process.env.PATH = savedPath;
    if (override !== undefined) process.env.FFMPEG_PATH = override;
  });
  delete process.env.FFMPEG_PATH;
  process.env.PATH = process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32') : '';
  const ffmpeg = resolveFfmpegPath();
  if (process.platform === 'win32' && fs.existsSync(FFMPEG_EXE)) assert.equal(ffmpeg, FFMPEG_EXE);
  const input = path.join(root, 'teste.mp4');
  execFileSync(ffmpeg, [
    '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=160x90:rate=24:duration=1',
    '-f', 'lavfi', '-i', 'sine=frequency=1000:duration=1', '-c:v', 'libx264', '-c:a', 'aac', input,
  ], { windowsHide: true, timeout: 30000 });
  const outputDir = path.join(root, 'Mídias convertidas');
  const mp3 = await extractAudioAsMp3(input, { outputDir });
  const wav = await convertAudioFormat(mp3, { outputDir, targetFormat: 'wav' });
  const mp4 = await transcodeVideo(input, { width: 112, removeAudio: true, outputDir });
  const gif = await videoToGif(input, { outputDir, fps: 12, width: 128 });
  for (const output of [mp3, wav, mp4, gif]) assert.equal(path.dirname(output), outputDir);
  assert.equal(streams(mp3)[0].codec_name, 'mp3');
  assert.equal(streams(wav)[0].codec_name, 'pcm_s16le');
  const video = streams(mp4);
  assert.equal(video.length, 1);
  assert.equal(video[0].width, 112);
  assert.equal(video[0].height, 64);
  assert.equal(streams(gif)[0].codec_name, 'gif');
  await assert.rejects(transcodeVideo(input, { width: 111, outputDir }), /pares/);
});

test('perfis persistem sem entradas, migram, toleram erros e permitem edição e exclusão', t=>{
  const root = temporaryFolder(t);
  const key = require.resolve('../core/configService');
  delete require.cache[key];
  const config = require(key);
  assert.ok(config.CONFIG_FILE.startsWith(root));
  fs.mkdirSync(config.CONFIG_DIR);
  fs.writeFileSync(config.CONFIG_FILE,'{');
  t.mock.method(console,'warn',()=>{});
  assert.deepEqual(config.loadConfig().profiles,[]);
  const [saved] = config.changeProfile({action:'save',value:{name:'Fotos para meu site',pinned:true,
    kind:'image',options:{width:1920,quality:85,targetFormat:'webp',inputPaths:['foto.png'],outputDir:'privado'}}});
  assert.deepEqual(saved.options,{width:1920,quality:85,targetFormat:'webp'});
  delete require.cache[key];
  const reloaded = require(key);
  assert.deepEqual(reloaded.loadConfig().profiles,[saved]);
  const [edited] = reloaded.changeProfile({action:'save',value:{...saved,name:'Outra',pinned:false}});
  assert.equal(edited.name,'Outra');
  assert.equal(edited.pinned,false);
  assert.deepEqual(reloaded.changeProfile({action:'delete',value:edited}),[]);
  t.mock.method(fs,'writeFileSync',()=>{throw Object.assign(new Error('bloqueado'),{code:'EACCES'});});
  assert.equal(reloaded.rememberLastPreset('image',{width:400}),null);
});
