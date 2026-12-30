const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const sharp=require('sharp');
const {execFileSync}=require('node:child_process');
const {gs,model,recognize}=require('../core/ocr');
test('OCR local em português inclui texto pesquisável e conserva as páginas',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uc-ocr-'));
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true,maxRetries:3}));
  const lines=['Relatório de produção','A conversão de documentos é rápida.','São Paulo tem muitas escolas.','A reunião começa às nove horas.','O número do pedido é 2026.'];
  const src='<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="1200"><rect width="100%" height="100%" fill="white"/>'+
    lines.map((line,i)=>'<text x="100" y="'+(200+i*160)+'" font-family="Arial" font-size="60">'+line+'</text>').join('')+'</svg>';
  const png=path.join(dir,'folha.png');
  await sharp(Buffer.from(src)).png().withMetadata({density:200}).toFile(png);
  const pdf=await require('../core/pdfConversionService').imagesToPdf([png,png],{outputDir:dir});
  const start=performance.now();
  const result=await recognize(pdf,{outputDir:dir});
  const elapsed=(performance.now()-start)/2;
  const text=execFileSync(gs,['-q','-dSAFER','-dBATCH','-dNOPAUSE','-sDEVICE=txtwrite','-sOutputFile=-','-f',result],{windowsHide:true,encoding:'utf8'});
  const words=s=>s.normalize('NFC').trim().split(/\s+/);
  const expected=words([...lines,...lines].join(' ')),got=words(text);
  function distance(expected,got){
  let row=Array.from({length:got.length+1},(_,i)=>i);
  for(const a of expected){
    const next=[row[0]+1];
    for(let j=1;j<=got.length;j++) next.push(Math.min(next[j-1]+1,row[j]+1,row[j-1]+Number(a!==got[j-1])));
    row=next;
  }
  return row.at(-1);
  }
  const errors=distance(expected,got);
  const chars=expected.join(' ');
  const charErrors=distance(chars,got.join(' '));
  console.log({charErrors,chars:chars.length,errors,words:expected.length,msPage:Math.round(elapsed),modelBytes:fs.statSync(model).size});
  assert(charErrors/chars.length<.03,text);
  assert.match(text,/Relatório de produção/);
  assert.match(text,/pedido é 2026/);
  assert.equal((await require('pdf-lib').PDFDocument.load(fs.readFileSync(result))).getPageCount(),2);
});
