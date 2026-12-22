const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function scratch(t) {
  const parent = path.resolve(os.tmpdir());
  const dir = fs.mkdtempSync(path.join(parent, 'converter-runtime-'));
  t.mock.method(os, 'homedir', () => dir);
  t.after(() => {
    assert.equal(path.dirname(dir), parent);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  });
  return dir;
}

test('iniciar a fila não carrega os motores nem modifica o PATH', t => {
  scratch(t);
  const before = process.env.PATH;
  const { QueueManager, supportedKinds } = require('../core/queueManager');
  assert.equal(new QueueManager().queue.length, 0);
  assert.equal(supportedKinds.length, 17);
  for (const name of ['sharp', 'fluent-ffmpeg', 'ffmpeg-static', 'ffprobe-static',
    '../core/pdfConversionService', '../core/docConversionService', '../core/imageVectorService']) {
    assert.equal(require.cache[require.resolve(name)], undefined, name);
  }
  require('../core/docConversionService');
  assert.equal(require.cache[require.resolve('../core/pdfConversionService')], undefined);
  assert.equal(process.env.PATH, before);
});

test('FFmpeg do npm reconstrói a grade incompleta e respeita ordem, dimensões e FPS', async t => {
  const root = scratch(t);
  const backup = process.env.FFMPEG_PATH;
  delete process.env.FFMPEG_PATH;
  t.after(() => {
    if (backup === undefined) delete process.env.FFMPEG_PATH;
    else process.env.FFMPEG_PATH = backup;
  });
  process.env.FFMPEG_PATH = require('ffmpeg-static');
  const { resolveFfmpegPath } = require('../infra/binaryPaths');
  assert.equal(resolveFfmpegPath(), process.env.FFMPEG_PATH);
  const sharp = require('sharp');
  const { buildSpritesheetFromImages } = require('../core/spriteService');
  const { spritesheetToVideo } = require('../core/spritesheetToVideoService');
  const colors = ['red', 'lime', 'blue'];
  const inputs = await Promise.all(colors.map(async background => {
    const file = path.join(root, background + '.png');
    await sharp({ create: { width: 31, height: 17, channels: 4, background } }).png().toFile(file);
    return file;
  }));
  const sheet = await buildSpritesheetFromImages(inputs, { columns: 2, outputDir: root });
  const { videoPath } = await spritesheetToVideo(sheet.sheetPath, { fps: 30000 / 1001, outputDir: root });
  const opts = { windowsHide: true, timeout: 15000 };
  const data = execFileSync(require('ffprobe-static').path, [
    '-v', 'error', '-show_entries', 'stream=width,height,nb_frames,r_frame_rate', '-of', 'json', videoPath,
  ], opts);
  const [video] = JSON.parse(data).streams;
  assert.deepEqual([video.width, video.height, video.nb_frames, video.r_frame_rate], [32, 18, '3', '30000/1001']);
  const rgb = execFileSync(resolveFfmpegPath(), [
    '-v', 'error', '-i', videoPath, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
  ], opts);
  for (let i = 0; i < 3; i++) {
    const offset = (i * 32 * 18 + 8 * 32 + 15) * 3;
    assert.ok(rgb[offset + i] > 200, colors[i]);
  }
});
