'use strict';
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {optionsFor}=require('../ui/catalog');
const config=require('./configService');
const {validateOutputName,withTemporaryDirectory}=require('../infra/outputService');
function flows(){
  const raw=config.loadConfig().flows;
  return Array.isArray(raw)?raw.filter(f=>typeof f?.name==='string' && typeof f.id==='string' && f.options && f.rename):[];
}
function changeFlow({action,id,name,options,rename={}}){
  const list=flows();
  if(action==='delete') return config.updateConfig({flows:list.filter(f=>f.id!==id)}).flows;
  if(action!=='save' || typeof name!=='string' || !name.trim() || name.length>64) throw Error('Informe o nome do fluxo.');
  if(list.some(f=>f.name.toLowerCase()===name.trim().toLowerCase())) throw Error('Nome de fluxo já utilizado.');
  const checked=optionsFor('image',options);
  if(!checked.width) throw Error('Defina a largura em Básico antes de salvar o fluxo.');
  const {prefix='',suffix='',original=true,sequence=false,conflict='number'}=rename;
  if(typeof prefix!=='string'||typeof suffix!=='string'||prefix.length>70||suffix.length>70||
    !['number','fail'].includes(conflict) || typeof original!=='boolean'||typeof sequence!=='boolean') throw Error('Confira os ajustes de destino.');
  validateOutputName(prefix+(original?'foto':'')+suffix+(sequence?'001':''));
  list.push({id:randomUUID(),name:name.trim(),options:checked,rename:{prefix,suffix,original,sequence,conflict}});
  return config.updateConfig({flows:list}).flows;
}
async function runImageFlow(input,options){
  const sharp=require('sharp');
  sharp.cache({files:0});
  return withTemporaryDirectory(options.outputDir,async tmp=>{
    const intermediate=path.join(tmp,path.parse(input).name+'.png');
    try{
      const img=sharp(input);
      if((await img.metadata()).pages>1) throw Error('O fluxo aceita imagens estáticas.');
      const pipeline=img.autoOrient().resize({width:options.width,withoutEnlargement:true});
      if(options.keepMetadata) pipeline.keepMetadata();
      await pipeline.png().toFile(intermediate);
    }catch(e){throw Error('Etapa 1 · Redimensionar · '+e.message);}
    try{
      return await require('../infra/imageConverter').convertImage(intermediate,{...options,width:undefined});
    }catch(e){throw Error('Etapa 2 · Converter · '+e.message);}
  });
}
module.exports={flows,changeFlow,runImageFlow};
