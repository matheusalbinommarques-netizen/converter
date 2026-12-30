import type {QueueEvent, Operation, Task} from './converter'
const valid:Operation={kind:'image',options:{targetFormat:'webp',quality:85}}
window.api.enqueueTasks({...valid,filePaths:['foto.png']})
// @ts-expect-error MP4 não é formato de imagem.
window.api.enqueueTasks({kind:'image',filePaths:['foto.png'],options:{targetFormat:'mp4'}})
// @ts-expect-error Limite inválido.
window.api.parallel(9)
// @ts-expect-error Uma conclusão exige a tarefa.
const event:QueueEvent={type:'task-completed',paused:false,task:null}
declare const task:Task
// @ts-expect-error Duração é numérica.
task.elapsedMs='breve'
// @ts-expect-error A largura não é opção da extração de áudio.
const operation:Operation={kind:'video-mp3',options:{width:80}}
