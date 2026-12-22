# Integridade dos arquivos e da fila

**Recomendação de entrega** — Bloquear a distribuição desta versão até que conversões com falha preservem os arquivos existentes e que a limpeza de temporários alcance apenas dados criados pela própria tarefa. Três comportamentos observados justificam essa decisão.

| ID | O que aconteceu no teste | Risco |
| --- | --- | --- |
| INT-01 · P0 | Três conversões de documentos moveram arquivos vizinhos da pasta de entrada e indicaram sucesso. | Um arquivo preexistente pode desaparecer do local de origem e ser confundido com o resultado da conversão. |
| INT-02 · P0 | Duas imagens distintas viraram um único resultado. Uma tentativa de vídeo que falhou reduziu a zero bytes uma saída válida anterior. | Perda de trabalho e histórico apontando para conteúdo incorreto. |
| INT-03 · P0 | A conversão de vídeo para spritesheet e a reconstrução do vídeo incluíram quadros antigos e apagaram arquivos de controle preexistentes. | Mistura de conteúdo entre trabalhos e exclusão de arquivos alheios. |

## Escopo e evidência

Ensaios em Windows, Node.js 24.18.0, com o código local sobre `0d29544` da branch `dev`. A camada de documentos e a transcodificação de vídeo fazem parte das alterações locais. Os trechos de gravação de imagens e gestão de temporários de spritesheets já estavam no commit. Os links abaixo apontam para os arquivos locais analisados. A numeração pode mudar após as correções.

Foram usados arquivos sintéticos em diretórios temporários exclusivos, com perfil, Downloads, configuração, dados dos aplicativos e pasta temporária redirecionados. As tarefas reais passaram por `createTask`, `QueueManager.addTask` e o evento `idle`. Os ensaios usaram Sharp, LibreOffice portátil e FFmpeg/FFprobe das dependências instaladas. A transcodificação recebeu `FFMPEG_PATH` explícito. A disponibilidade do FFmpeg em uma instalação limpa é uma verificação separada.

**Limites da evidência** — A medição de custo da busca na fila usou tarefas simuladas. As observações sobre botões, fechamento da janela, ausência de cancelamento e renderização vieram da leitura do código. Nenhum dos resultados abaixo mede o desempenho do instalador ou de uma máquina limpa.

## INT-01 · Documento inválido move arquivo vizinho

O [serviço de documentos](../../core/docConversionService.js#L159) procura na pasta de entrada um arquivo com o mesmo nome base e a extensão de destino. Se o encontrar, usa `renameSync` para movê-lo. Esse trecho é chamado nas rotas [DOCX](../../core/docConversionService.js#L218), [PPTX](../../core/docConversionService.js#L265), [XLSX](../../core/docConversionService.js#L312) e [PDF](../../core/docConversionService.js#L359). O serviço também pode aceitar um resultado antigo que já exista no destino. A reprodução independente desse caso em PDF → DOCX aparece na [operação 13 da matriz](conversoes.md).

Nos três testes reais, havia um único arquivo de controle de 40 bytes ao lado de cada entrada. O destino começava vazio. O LibreOffice retornou código 0, com erro de leitura em `stderr`. A fila registrou `completed` três vezes. Em todos os casos o arquivo de controle desapareceu da pasta de origem e o arquivo apontado pela fila continha exatamente seus 40 bytes.

| Entrada sintética | Conteúdo | Controle preexistente | Resultado observado |
| --- | --- | --- | --- |
| `relatorio.docx` | 8.192 bytes nulos | `relatorio.pdf` | Controle movido para a saída de PDFs |
| `tabela.xlsx` | Bytes hexadecimais `50 4B 03 04 00 00 00 00` | `tabela.pdf` | Controle movido para a saída de PDFs |
| `carta.pdf` | `%PDF-1.3`, quebra de linha e `%%EOF` | `carta.docx` | Controle movido para a saída de DOCX |

O PPTX compartilha a rotina de fallback. Seu comportamento com este cenário ainda precisa de ensaio próprio.

### Reprodução isolada do caso DOCX

Use uma cópia de desenvolvimento no Windows com as dependências e os binários locais disponíveis. Execute o bloco no PowerShell a partir da raiz do projeto. O exemplo recria a condição observada usando somente arquivos inventados. Ele cria um perfil novo no diretório temporário do sistema e deixa a pasta para inspeção. **Não use documentos reais nem aponte para pastas já existentes.**

```powershell
@'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { once } = require('node:events')
const { createRequire } = require('node:module')
assert.equal(process.platform, 'win32')
const fromRepo = createRequire(path.resolve('package.json'))
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'conv-fila-repro-'))
const local = (...parts) => path.join(home, ...parts)
process.chdir(home)
Object.assign(process.env, {
  USERPROFILE: home, HOME: home, TEMP: local('tmp'), TMP: local('tmp'),
  APPDATA: local('Roaming'), LOCALAPPDATA: local('Local'), NODE_ENV: 'development'
})
for (const dir of ['tmp', 'Roaming', 'Local']) fs.mkdirSync(local(dir))
assert.equal(os.homedir(), home)
assert.equal(os.tmpdir(), local('tmp'))
const { QueueManager } = fromRepo('./core/queueManager')
const { createTask } = fromRepo('./core/taskTypes')
const input = local('relatorio.docx')
const sibling = local('relatorio.pdf')
const marker = Buffer.from('existing sibling, unrelated to converter')
fs.writeFileSync(input, Buffer.alloc(8192), { flag: 'wx' })
fs.writeFileSync(sibling, marker, { flag: 'wx' })
async function check() {
  const queue = new QueueManager()
  const task = createTask({ kind: 'docx-pdf', inputPaths: [input] })
  const idle = once(queue, 'idle')
  queue.addTask(task)
  await idle
  const out = task.resultPaths?.[0]
  console.log({
    home, status: task.status, siblingPreserved: fs.existsSync(sibling),
    outputIsMarker: Boolean(out && fs.readFileSync(out).equals(marker))
  })
  assert.equal(task.status, 'failed')
  assert.deepEqual(fs.readFileSync(sibling), marker)
}
check().catch(err => { console.error(err); process.exitCode = 1 })
'@ | node -
```

As asserções representam o comportamento esperado **após** a correção. Na versão auditada o resultado observado foi `completed`, controle ausente e saída igual ao controle. O código acima foi adaptado do ensaio para facilitar a repetição. A mensagem exata do LibreOffice pode variar por versão.

## INT-02 · Colisão de nomes e gravação interrompida

Repita cada cenário em um perfil descartável novo, com o mesmo isolamento do exemplo anterior, antes de carregar os módulos da aplicação.

1. **Imagens, teste real.** Criar `A/foto.png` vermelha e `B/foto.png` azul, ambas RGB de 64 × 64. Enfileirar uma tarefa `image` por arquivo, na ordem A, B, com `targetFormat: 'png'`. Ler os pixels de cada saída ao receber `task-completed` e reler a primeira após `idle`. A primeira leitura retornou RGB (255, 0, 0). A segunda e a releitura da primeira retornaram (0, 0, 255). Duas tarefas concluídas apontavam para o mesmo `Imagens convertidas/foto.png`. O [conversor de imagem](../../infra/imageConverter.js#L72) usa o nome base e escreve diretamente no caminho final.
2. **Vídeo, teste real.** Gerar `clip.mp4` usando a fonte sintética do FFmpeg `color=c=red:s=64x64:r=24:d=0.25` e formato de pixel `yuv420p`. Apontar `FFMPEG_PATH` para o binário de `ffmpeg-static`. Executar `video-convert` em MP4 com 128 × 128 e aguardar a conclusão. Repetir com 127 × 127. A primeira saída `clip_mp4.mp4` tinha 1.765 bytes. A segunda tarefa falhou com `width not divisible by 2 (127x127)` e a saída anterior passou a ter zero bytes. O [serviço](../../core/videoConversionService.js#L167) usa `-y` sobre o destino final.

Os tamanhos medidos descrevem a execução local. O teste de regressão deve comparar os bytes do resultado antes e depois da tentativa malsucedida. Ele deve continuar válido se o codificador mudar de versão.

## INT-03 · Temporários de spritesheets

Teste real em perfil descartável com o [extrator](../../infra/videoConverter.js#L212), o [gerador](../../core/videoSpritesheetService.js#L54) e a [reconstrução](../../core/spritesheetToVideoService.js#L222).

1. Criar `clip.mp4` com a fonte FFmpeg `color=c=red:s=64x64:r=24:d=1` e confirmar 24 quadros com FFprobe.
2. Dentro da pasta sintética `Spritesheets criados/clip_frames`, colocar um PNG azul de 64 × 64 chamado `frame-000025.png` e um controle `user-marker.txt`. Pedir `video-spritesheet` com `frameCount: 16`. A tarefa terminou como `completed`. O JSON informou 25 quadros. A pasta preexistente e o controle sumiram. O serviço extrai todos os quadros e agrega os PNGs antigos que atendem ao padrão de nomes.
3. Dentro de `Videos e audios criados/clip_sheet_rebuild_frames` incluir outro PNG azul com o mesmo nome e outro controle de texto. Pedir `spritesheet-video` com a folha do passo anterior e `fps: 12`. O MP4 reconstruído tinha 26 quadros e o segundo controle também sumiu.
4. Em um ensaio independente, usar uma folha de 33 × 33 com metadados de um quadro do mesmo tamanho. A reconstrução falhou e deixou `frame-000000.png` na pasta de trabalho. A limpeza ocorre depois da conversão bem-sucedida e não cobre todos os caminhos de erro.

## Fila, configuração e verificações automatizadas

| Natureza | Evidência | Mudança recomendada |
| --- | --- | --- |
| Real · ordem e recuperação | Dois PNGs válidos com um caminho ausente entre eles produziram `completed → failed → completed`, nessa ordem, seguido de `idle`. A [fila](../../core/queueManager.js#L46) continuou após a falha. | Manter a ordem de entrada e o isolamento entre tarefas no teste de regressão. |
| Real · resultado incompleto | Uma única tarefa de spritesheet com os mesmos três caminhos foi marcada `completed` com apenas dois quadros. [A filtragem](../../core/spriteService.js#L18) descarta entradas ausentes. [O JSON](../../infra/spritesheetGenerator.js#L89) inclui caminhos absolutos de origem. | Validar todas as entradas antes de compor. Usar índices ou nomes relativos no arquivo compartilhável. |
| Real · preferências | Salvar imagem com largura 42 e depois GIF com 9 fps fez `getLastPreset('image')` retornar `null`. [O serviço](../../core/configService.js#L80) usa um único registro. Uma pasta personalizada gravada na configuração ficou vazia após as conversões de imagem. | Salvar preferências por tipo e consultar uma única regra de destino, compartilhada por todos os conversores. |
| Real · isolamento de testes | [test-config.js](../../samples/test-config.js#L19) trocou o preset de GIF por WebP de largura 1.024 e qualidade 80 no mesmo arquivo usado pelo app. [test-queue.js](../../samples/test-queue.js#L32) imprimiu falha para uma imagem ausente e saiu com código 0. | Usar perfil temporário nos testes. Conferir resultado e conteúdo com asserções e sinalizar falhas ao executor. |
| Simulação · custo da fila | Substituir `_runTask` por uma transição imediata de `running` a `completed`, silenciar logs e contar leituras de `status` com um getter. Para 1.000 tarefas, a busca leu `status` 501.500 vezes e [reteve 1.000 objetos](../../core/queueManager.js#L31) após `idle`. | Usar cursor para os pendentes e limitar o histórico. Medir separadamente o custo da interface e dos motores reais. |
| Inspeção · interface e encerramento | [Limpar fila](../../index.html#L1128) esvazia a lista visual, e [eventos posteriores](../../index.html#L1158) podem reinserir itens. [O plano FL3](../03-plano-testes-mvp.md#L75) já prevê que a execução continue. [Fechar a janela](../../main.js#L299) encerra o app no Windows sem aguardar a fila. | Distinguir limpar concluídas, cancelar pendentes e interromper a tarefa atual. Consultar a fila ao fechar e oferecer aguardar ou cancelar com segurança. |

## Contrato de execução proposto

1. **Validar a tarefa.** Conferir se cada entrada existe, se o conjunto está completo, se as opções são compatíveis com o codificador e se o destino permite gravação. Registrar quantas entradas, páginas ou quadros são esperados.
2. **Isolar o trabalho.** Criar com `mkdtemp` uma pasta exclusiva por tarefa no volume do destino. Manter separado o perfil temporário do LibreOffice. Encaminhar ali todas as saídas intermediárias, inclusive páginas, PNGs, metadados e resultados do FFmpeg.
3. **Controlar a execução.** Associar os processos à tarefa, acompanhar cancelamento e limite de tempo. Aguardar o encerramento dos processos e das escritas pendentes antes da limpeza.
4. **Validar o resultado.** Exigir que cada arquivo tenha sido criado nesta execução, que seja legível e tenha formato e quantidade coerentes. Para vídeo, verificar as trilhas esperadas. Para documentos, confirmar que um leitor do formato consegue abrir o arquivo. Para spritesheets, validar a correspondência entre imagem e JSON.
5. **Publicar sem sobrescrita implícita.** Usar reserva exclusiva de nome com nova tentativa em caso de colisão, inclusive entre duas instâncias. Adotar um sufixo previsível como `foto (2).png`. Para conjuntos, publicar uma pasta única após validar todos os componentes. Um resultado anterior precisa permanecer intacto se a nova execução falhar.
6. **Finalizar uma vez.** Emitir `completed` somente após publicar e registrar os caminhos definitivos. Em falha ou cancelamento, informar a causa e limpar em `finally` apenas o diretório que a tarefa comprovadamente criou. Um erro de limpeza precisa ficar visível para diagnóstico sem apagar outros arquivos.

## Testes de aceite do primeiro lote

Os casos abaixo são critérios de liberação propostos. Devem rodar com perfis descartáveis, verificar o conteúdo em disco e falhar automaticamente quando uma garantia for violada.

| Caso | Condição para aprovar |
| --- | --- |
| A1 · Falha de documento | Exercitar DOCX, PPTX, XLSX e PDF inválidos com arquivo vizinho, destino antigo e ambos. Os arquivos preexistentes mantêm localização e conteúdo. A tarefa falha sem publicar saída. |
| A2 · Colisões | Duas imagens homônimas e diferentes geram caminhos distintos e preservam suas cores. Repetir com duas instâncias e com um destino já ocupado. |
| A3 · Falha de gravação | Repetir a conversão incompatível de vídeo e simular falta de espaço durante a escrita. O vídeo anterior preserva todos os bytes. Nenhum arquivo vazio aparece como concluído. |
| A4 · Temporários | Repetir os dois sentidos de spritesheet com controles preexistentes. Os controles e PNGs antigos permanecem intactos. A seleção de 16 quadros em um vídeo de 24 produz os 16 previstos, sem conteúdo de outra tarefa. A volta contém os mesmos 16 quadros. |
| A5 · Conjunto incompleto | Remover uma entrada sintética antes do início da tarefa agrupada. O erro identifica o item ausente. Não há folha parcial marcada como concluída. |
| A6 · Continuidade e cancelamento | Uma falha intermediária permite concluir a tarefa seguinte. Cancelar uma pendente impede o início do motor. Cancelar uma ativa encerra os processos da tarefa, preserva arquivos anteriores e emite um único estado terminal. |
| A7 · Isolamento do executor | Executar a suíte duas vezes com perfis novos. Não há alteração no perfil real. Uma asserção quebrada produz código de saída diferente de zero. |
