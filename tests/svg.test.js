const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const { rasterToSvg } = require('../core/imageVectorService');

test('SVG incorpora a imagem local, inclusive com EXIF, sem ImageMagick', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'uc-svg-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  for (const format of ['png','jpeg','webp']) {
    const input = path.join(dir, 'Férias-' + format + '.' + format);
    let pipeline = sharp({create:{width:512,height:120,channels:3,background:'#5049ef'}});
    if (format === 'jpeg') pipeline = pipeline.withMetadata({orientation:6});
    await pipeline.toFormat(format).toFile(input);
    const file = await rasterToSvg(input,{outputDir:dir});
    const svg = await fs.readFile(file,'utf8');
    assert(svg.includes('xlink:href="data:image/png;base64,'));
    assert(!svg.includes(dir));
    const pixels = await sharp(Buffer.from(svg)).raw().toBuffer({resolveWithObject:true});
    const {width,height} = pixels.info;
    assert.deepEqual([width,height],format === 'jpeg' ? [120,512] : [512,120]);
    assert(pixels.data[2] > 220);
  }
});
