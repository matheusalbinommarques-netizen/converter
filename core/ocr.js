'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {promisify}=require('node:util');
const gunzip=promisify(require('node:zlib').gunzip);
const {runProcess}=require('../infra/processRunner');
const {BIN_ROOT}=require('../infra/binaryPaths');
const {withTemporaryDirectory}=require('../infra/outputService');
const model=process.resourcesPath && !process.defaultApp
  ? path.join(BIN_ROOT,'ocr','por.traineddata.gz')
  : require.resolve('@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz');
const gs=path.join(BIN_ROOT,'gs','gswin64c.exe');
async function recognize(file,{outputDir,dpi=200}){
  const out=path.join(outputDir,path.parse(file).name+'_pesquisavel.pdf');
  return withTemporaryDirectory(outputDir,async dir=>{
    await fs.writeFile(path.join(dir,'por.traineddata'),await gunzip(await fs.readFile(model)));
    const env={...process.env,TESSDATA_PREFIX:dir+path.sep,TEMP:dir,TMP:dir};
    for(const k of Object.keys(env)) if(/^GS_/i.test(k)) delete env[k];
    await runProcess(gs,['-q','-dSAFER','-dBATCH','-dNOPAUSE','-dPDFSTOPONERROR',
      '-sDEVICE=pdfocr24','-sOCRLanguage=por','-r'+dpi,'-sOutputFile=ocr.pdf','-f',path.resolve(file)],
      {env,cwd:dir,stage:'Reconhecendo texto em português'});
    await fs.rename(path.join(dir,'ocr.pdf'),out);
    return out;
  });
}
module.exports={recognize,gs,model};
