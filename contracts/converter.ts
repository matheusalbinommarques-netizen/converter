type Format='webp'|'jpg'|'png'
type ImageOptions={targetFormat?:Format; quality?:number; width?:number; background?:string; keepMetadata?:boolean; targetKB?:number; minQuality?:number; minWidth?:number}
type Grid={columns?:number;rows?:number;frameWidth?:number;frameHeight?:number;frameCount?:number;fps?:number;videoFps?:number}
type Pages={imageFormat?:Format;dpi?:number;quality?:number}
type Clip={startSec?:number;endSec?:number}
type Audio=Clip & {bitrate?:number | `${number}k`}
type Empty=Record<string,never>
export interface Options {
  image:ImageOptions
  'image-svg':Empty
  'image-pdf':Empty
  'video-convert':Clip & {gpu?:boolean;targetFormat?:'mp4'|'webm'|'mkv';width?:number;height?:number;crf?:number;removeAudio?:boolean;targetMB?:number}
  'video-gif':Clip & {width?:number;fps?:number}
  'video-mp3':Audio
  'audio-convert':Audio & {targetFormat?:'mp3'|'wav'|'ogg'|'flac'|'aac'|'m4a'}
  'pdf-organize':Empty
  'pdf-compress':{targetKB?:number}
  'pdf-image':Pages
  'pdf-docx':Empty
  'docx-pdf':Empty
  'pptx-pdf':Empty
  'xlsx-pdf':Empty
  'pptx-image':Pages
  'xlsx-image':Pages
  spritesheet:{columns?:number;outputName?:string}
  'video-spritesheet':{width?:number;frameCount?:number;columns?:number;outputName?:string}
  'gif-sheet':{columns?:number}
  'gif-frames':Empty
  'pixel-art':{scale?:number;trim?:boolean}
  atlas:{spacing?:number;trim?:boolean}
  icons:Empty
  trace:{detail?:number;threshold?:number;invert?:boolean}
  ocr:{dpi?:number}
  'spritesheet-video':Grid
}
export type Kind=keyof Options
export type Operation={[K in Kind]:{kind:K;options:Options[K]}}[Kind]
type Paths={flowName?:string;outputDir?:string;plannedName?:string;conflict?:'number'|'fail';pageOrder?:number[]}
export type Task={[K in Kind]:{kind:K;options:(Options[K] extends Empty ? {} : Options[K]) & Paths}}[Kind] & {
  id:string;batchId:string;inputPaths:string[];status:'pending'|'running'|'completed'|'failed'|'cancelled'
  progress:{stage:string;percent?:number|null;etaMs?:number|null}|null
  resultPaths:string[]|null;errorMessage:string|null;elapsedMs:number|null;inputBytes:number|null;outputBytes:number|null
  cancelling?:boolean;publishing?:boolean;warning?:string
}
export type QueueEvent=({type:'idle'|'queue-state';task:null}|{
  type:`task-${'added'|'started'|'progress'|'completed'|'cancelled'|'failed'}`;task:Task}) & {paused:boolean}
type Selection={path:string;size:number|null;directory?:boolean}
type Profile=Operation & {name:string;pinned:boolean;id:string}
type Batch=Operation & {flowId?:string;retryIds?:string[];filePaths:string[];outputDir?:string|null;remember?:boolean;pageOrder?:number[]|null
  rename?:{prefix?:string;suffix?:string;original?:boolean;sequence?:boolean;conflict?:'number'|'fail'}}
type Limit=1|2|3|4
type Image={width:number;height:number}
type Recovered=Pick<Task,'id'|'kind'|'options'|'inputPaths'|'batchId'|'status'>
type Flow={id:string;name:string;options:ImageOptions;rename:NonNullable<Batch['rename']>}
type Watch={input:string;output:string;flow:Flow;paused:boolean;count:number;error:string}
type ReleaseStatus={version?:string;ready?:boolean;automatic:boolean;deferred:boolean;message:string}
export interface Channels {
  update:[{action:'status'|'later'|'check'|'download'|'install'}|{action:'auto';enabled:boolean},ReleaseStatus]
  flows:[{action:'save';name:string;options:ImageOptions;rename:Flow['rename']}|{action:'delete';id:string},Flow[]]
  monitor:[{action:'status'|'start'|'pause'|'stop';id?:string},Watch|null]
  'choose-files':[Kind|null,Selection[]]
  'choose-folder':[void,Selection[]]
  'scan-folder':[{paths:string[];recursive:boolean},{files:Selection[];ignored:number}]
  'scan-cancel':[void,void]
  'explorer-toggle':[boolean,boolean]
  'pick-output':[void,string|null]
  'file-preview':[string,(Image & {url:string;animated:boolean})|null]
  'sheet-preview':[string,Image & {metadata:Grid|null;url?:string}]
  'compare-image':[{file:string;options:ImageOptions},Image & {original:string;converted:string;before:number;after:number;warning?:string}]
  'media-preview':[{file:string;audio:boolean;proxy?:boolean},{url:string;duration:number;wave?:string;proxy:boolean}]
  'trace-preview':[{file:string;options:Options['trace']},string]
  'pdf-pages':[string[],{file:number;page:number;index:number;url:string}[]]
  plan:[Batch,{inputPaths:string[];plannedName:string;collision:boolean;display:string;names:string[]}[]]
  parallel:[Limit,Limit]
  recover:[{action:'resume'|'discard'}|{action:'review';id:string},void|{job:Recovered;files:Selection[]}]
  'set-paused':[boolean,boolean]
  'profile-change':[{action:'delete';value:{id:string}}|{action:'save';value:Operation & {name:string;pinned:boolean;id?:string}},Profile[]]
  'get-session':[void,{flows:Flow[];profiles:Profile[];explorer:boolean;parallel:Limit;recovery:Recovered[];recoveryError?:boolean;tasks:Task[];version:string;paused:boolean;destinations:Record<Kind,string>}]
  'config-get-last-preset':[Kind,Options[Kind]|null]
  'enqueue-tasks':[Batch,Task[]]
  'open-in-folder':[string,void]
  'cancel-task':[string,boolean]
  'clear-finished':[void,string[]]
  'set-theme':[boolean,void]
}
export type Invoke<K extends keyof Channels>=(payload:Channels[K][0])=>Promise<Channels[K][1]>
export interface Bridge {
  chooseFiles:Invoke<'choose-files'>
  chooseFolder:Invoke<'choose-folder'>
  scanFolder:Invoke<'scan-folder'>
  cancelScan:Invoke<'scan-cancel'>
  explorer:Invoke<'explorer-toggle'>
  pickOutput:Invoke<'pick-output'>
  preview:Invoke<'file-preview'>
  sheetPreview:Invoke<'sheet-preview'>
  compare:Invoke<'compare-image'>
  mediaPreview:Invoke<'media-preview'>
  tracePreview:Invoke<'trace-preview'>
  pdfPages:Invoke<'pdf-pages'>
  plan:Invoke<'plan'>
  update:Invoke<'update'>
  onUpdate(callback:(status:ReleaseStatus)=>void):void
  flows:Invoke<'flows'>
  monitor:Invoke<'monitor'>
  parallel:Invoke<'parallel'>
  recover:Invoke<'recover'>
  setPaused:Invoke<'set-paused'>
  changeProfile:Invoke<'profile-change'>
  getSession:Invoke<'get-session'>
  getLastPreset:Invoke<'config-get-last-preset'>
  enqueueTasks:Invoke<'enqueue-tasks'>
  openInFolder:Invoke<'open-in-folder'>
  cancelTask:Invoke<'cancel-task'>
  clearFinished:Invoke<'clear-finished'>
  setTheme:Invoke<'set-theme'>
  onFiles(callback:(files:Selection[])=>void):void
  scanProgress(callback:(count:number)=>void):()=>void
  onExplorer(callback:(data:Operation & {files:Selection[]})=>void):Promise<void>
  onQueueEvent(callback:(event:QueueEvent)=>void):()=>void
}
declare global {interface Window {api:Bridge}}
