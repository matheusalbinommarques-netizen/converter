'use strict';
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const { modes, grouped } = require('../ui/catalog');
const { validateOutputName, getSubfolderNameForKind } = require('../infra/outputService');

function outputSpec(kind, first, opts) {
  const original = path.parse(first).name;
  const fmt = opts.targetFormat;
  const specs = {
    'gif-sheet':[original+'_sheet','png','json'],'gif-frames':[original+'_quadros'],
    'pixel-art':[original+'_pixel','png','json'],atlas:[original+'_atlas','png','json'],
    trace:[original+'_contornos','svg'],icons:[original+'_icones'],ocr:[original+'_pesquisavel','pdf'],
    image:[original, fmt], 'image-svg':[original,'svg'], 'image-pdf':[original,'pdf'],
    'video-convert':[original+'_'+fmt,fmt], 'audio-convert':[original+'_'+fmt,fmt],
    'video-mp3':[original+'_audio','mp3'], 'video-gif':[original,'gif'],
    spritesheet:[opts.outputName || 'spritesheet','png','json'],
    'video-spritesheet':[opts.outputName || original+'_sheet','png','json'],
    'spritesheet-video':[original+'_rebuild','mp4'], 'pdf-docx':[original,'docx'],
    'pdf-organize':[original+'_editado','pdf'], 'pdf-compress':[original+'_leve','pdf'],
  };
  const [stem,...ext] = specs[kind] || (modes[kind].paged ? [original] : [original,'pdf']);
  return {original,stem,ext};
}
async function plan(kind, paths, options, rename = {}, outputDir) {
  const dir = outputDir || path.join(os.homedir(),'Downloads','Mídias convertidas',getSubfolderNameForKind(kind));
  const used = new Set((await fs.readdir(dir).catch(e=>{
    if (e.code==='ENOENT') return [];
    throw e;
  })).map(name=>name.toLowerCase()));
  const {prefix='',suffix='',original=true,sequence=false,conflict='number'} = rename;
  if (typeof prefix!=='string' || typeof suffix!=='string' || !['number','fail'].includes(conflict))
    throw Error('Confira o padrão de nomes.');
  const groups = grouped(kind) ? [paths] : paths.map(p=>[p]);
  return groups.map((inputPaths,index)=>{
    const spec = outputSpec(kind,inputPaths[0],options);
    let stem = spec.stem;
    if (prefix || suffix || sequence || !original) {
      stem = prefix + (original ? spec.original : '') + suffix;
      if (sequence) stem += (stem ? '-' : '') + String(index+1).padStart(3,'0');
    }
    validateOutputName(stem);
    if (stem.length>220) throw Error('Nome de saída muito longo.');
    let i=1, plannedName, names, collision=false;
    do {
      plannedName = stem + (i===1 ? '' : ' ('+i+')');
      names = spec.ext.length ? spec.ext.map(x=>plannedName+'.'+x) : [plannedName];
      if (!names.some(n=>used.has(n.toLowerCase()))) break;
      collision=true;
      i++;
    } while (conflict==='number');
    for(const n of names) used.add(n.toLowerCase());
    return {inputPaths,plannedName,conflict,collision, names,
      display:kind==='icons' ? plannedName+' / favicon.ico + 10 PNG' :
        kind==='gif-frames' ? plannedName+' / quadro-0001.png …' : spec.ext.length ? names.join(' + ') : plannedName+' / '+plannedName+'_page-001.'+options.imageFormat+' …'};
  });
}

async function scan(entries, recursive, signal, progress=()=>{}) {
  const files=[];
  let ignored=0;
  const seen=new Set();
  async function visit(p, depth) {
    signal.throwIfAborted();
    try {
      const stat=await fs.lstat(p);
      if (stat.isSymbolicLink()) { ignored++; return; }
      if (stat.isFile()) {
        files.push({path:p,size:stat.size});
        if(files.length%100===0) progress(files.length);
      } else if (stat.isDirectory() && (!depth || recursive)) {
        const key=p.toLowerCase();
        if(seen.has(key)) return;
        seen.add(key);
        for await(const entry of await fs.opendir(p)) await visit(path.join(p,entry.name),depth+1);
      } else ignored++;
    } catch (e) {
      signal.throwIfAborted();
      if (!e.code) throw e;
      ignored++;
    }
  }
  for (const p of entries) await visit(p,0);
  signal.throwIfAborted();
  files.sort((a,b)=>a.path.localeCompare(b.path,'pt-BR',{numeric:true}));
  return {files,ignored};
}
module.exports={plan,scan,outputSpec};
