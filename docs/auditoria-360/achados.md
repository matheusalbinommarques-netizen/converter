# Registro dos 26 achados

Três P0 exigem contenção imediata por risco de perda de arquivos. Dezessete P1 afetam a confiabilidade, o uso ou a distribuição. Seis P2 reduzem qualidade ou aumentam custo. A prioridade estima o impacto de cada achado. As letras A–D remetem ao [plano de trabalho](plano.md).

Os ensaios executaram código com arquivos sintéticos. Medições incluem inventários e contagens. Simulações substituíram partes da interface ou do motor. Inspeções identificam riscos e decisões de projeto pelo código. As referências apontam à árvore local anterior à auditoria.

## INT-01 · P0 · Documento inválido move um arquivo vizinho

Dados · Ensaio · Lote A

DOCX, XLSX e PDF inválidos levaram a fila a mover o arquivo de controle e informar sucesso. Um destino antigo também foi aceito.

**Aceite proposto** — Remover o fallback. Exigir um arquivo novo e legível em área exclusiva. Preservar os vizinhos nos quatro formatos.

`core/docConversionService.js:155-189`

## INT-02 · P0 · Sobrescrita pode destruir a saída anterior

Dados · Ensaio · Lote A

Duas fotos de mesmo nome viraram uma. Uma falha de vídeo reduziu uma saída de 1.765 bytes para zero. Uma nova execução de PDF deixou páginas antigas.

**Aceite proposto** — Reservar nome exclusivo e publicar só após validação. Repetir com nome ocupado e falha de escrita sem alterar os bytes antigos.

`infra/imageConverter.js:72-98` · `core/videoConversionService.js:167-203` · `core/pdfConversionService.js:121-195`

## INT-03 · P0 · A limpeza de quadros apaga arquivos preexistentes

Dados · Ensaio · Lote A

Nos dois sentidos, um PNG antigo entrou na conversão e um marcador alheio foi apagado.

**Aceite proposto** — Usar mkdtemp por tarefa e finally. Preservar pasta e arquivos antigos na conversão, no cancelamento e no erro.

`infra/videoConverter.js:218-266` · `core/videoSpritesheetService.js:109-129` · `core/spritesheetToVideoService.js:225-295`

## MOT-01 · P1 · Três modos dependem do FFmpeg global

Conversão · Ensaio · Lote B

Com PATH mínimo, MP3, áudio e vídeo deram ENOENT. Com o caminho do motor embarcado, funcionaram. A inicialização exige três binários locais, mesmo para imagem simples.

**Aceite proposto** — Resolver por operação. Se um motor faltar, manter os demais acessíveis. Testar FFmpeg e FFprobe em Windows limpo.

`core/videoConversionService.js:20-39` · `infra/binaryPaths.js:43-47`

## MOT-02 · P1 · A saída da imagem pode mudar sem aviso

Conversão · Ensaio · Lote C

PNG 100 reduziu 4.096 cores a 256. WebP animado passou de 12 quadros a 1. Uma foto perdeu a orientação EXIF.

**Aceite proposto** — Testar pixels, rotação, transparência e quadros. Tornar redução de paleta opcional e avisar perdas inevitáveis.

`infra/imageConverter.js:79-98`

## MOT-03 · P1 · Quantidade de quadros e FPS ignorados

Conversão · Ensaio · Lote C

O limite de 16 resultou em 24 quadros. A reconstrução pedida a 12 fps saiu a 24 fps.

**Aceite proposto** — Definir amostragem e precedência do valor explícito. Verificar duração e contagem no resultado.

`core/videoSpritesheetService.js:54-87` · `core/spritesheetToVideoService.js:217-220`

## MOT-04 · P1 · Lote incompleto aparece como concluído

Conversão · Ensaio · Lote A

Uma das três entradas estava ausente. A folha saiu com dois quadros e a tarefa foi concluída.

**Aceite proposto** — Validar o conjunto completo e sua geometria antes de compor. Identificar a entrada ausente.

`core/spriteService.js:18-30` · `infra/spritesheetGenerator.js:22-66`

## MOT-05 · P2 · Redimensionamento incompatível com o codificador

Conversão · Ensaio · Lote C

Um MP4 160 × 90 com largura 112 gerou altura 63 e falhou.

**Aceite proposto** — Calcular dimensão par quando exigida, antecipar dimensões finais e testar valores ímpares.

`core/videoConversionService.js:180-190`

## UX-01 · P1 · Arrastar arquivos pode não selecionar nada

Interface · Simulação · Lote C

O preload produz o evento correto. A tela ainda tenta usar File.path, removido no Electron 32.

**Aceite proposto** — Unificar seletor e arraste e testar no Explorer com dois arquivos, acentos e espaços.

`preload.js:37-58` · `index.html:1011-1023`

## UX-02 · P1 · A fila esconde a causa e não encerra o aviso

Interface · Simulação · Lote C

Após falha e idle, a tela manteve “Processando na fila...”. O item dependia de um ponto vermelho.

**Aceite proposto** — Mostrar motivo, resultado, contagem final e ação de repetir só a falha. Manter “Mostrar na pasta” visível.

`index.html:902-938,1120-1165`

## UX-03 · P1 · A seleção pode ficar inválida ou ser enviada duas vezes

Interface · Simulação · Lote C

Trocar de operação manteve um PNG pronto para DOCX. Dois cliques antes da resposta geraram dois envios. O filtro XLSX aceita tudo.

**Aceite proposto** — Revalidar no renderer e no processo principal. Bloquear reenvio até a confirmação e preservar a seleção em erro.

`main.js:54-131,163-204` · `index.html:1026-1144`

## UX-04 · P1 · As preferências visíveis divergem das enviadas

Interface · Simulação · Lote C

GIF HD enviou 720/12 em lugar de 720/15. Seis de sete modos perderam ajustes na restauração. A configuração só guarda um preset.

**Aceite proposto** — Usar um modelo por operação, migrar o registro anterior e conferir ida e volta dos 21 presets e valores manuais.

`index.html:816-855,1035-1056` · `core/configService.js:80-114`

## UX-05 · P1 · A primeira tela quebra sem rede

Interface · Medição · Lote B

Sem CDN, campos incompatíveis surgiram juntos. O botão ficou a 2.016 px do topo em área de 681 px.

**Aceite proposto** — Gerar CSS com tema completo, empacotar fontes e verificar sem cache nem rede. Tornar a ação principal visível na janela inicial.

`index.html:6-10` · `styles/input.css:3-5` · `main.js:28-31`

## UX-06 · P1 · O teclado não alcança a seleção principal

Interface · Medição · Lote C

A área clicável é uma div. Apenas 1 de 21 campos tinha rótulo associado no DOM. Há ações que aparecem ao passar o mouse.

**Aceite proposto** — Usar botões, rótulos, foco visível e resumo anunciado. Aprovar o lote misto com teclado e Narrador.

`index.html:492-525,928-935,974`

## UX-07 · P2 · Faltam ordem, destino e revisão antes de iniciar

Interface · Inspeção · Lote C

A seleção exibe quantidade. A pessoa não consegue reordenar páginas ou conferir caminhos. O fluxo de imagem ignorou a pasta personalizada.

**Aceite proposto** — Oferecer lista ordenável, destino e nomes previstos, inclusive para grupos. Exibir todas as saídas.

`index.html:857-879,915-935` · `infra/outputService.js:38-42`

## FIL-01 · P1 · Limpar a tela não interrompe o trabalho

Fila · Simulação · Lote C

A tarefa reapareceu após limpar. A janela pode fechar com processos ativos. A fila não possui cancelamento.

**Aceite proposto** — Separar limpar concluídas, cancelar pendentes e interromper atual. Confirmar saída com trabalho ativo. Testar limpeza e estado final único.

`index.html:1128-1165` · `main.js:299-304` · `core/queueManager.js:31-69`

## FIL-02 · P2 · O custo de atualizar o lote cresce com o histórico

Fila · Simulação · Lote D

1.000 tarefas simuladas produziram 501.500 leituras de status. A tela recria todas as linhas por evento. SVG usa processo síncrono.

**Aceite proposto** — Usar cursor, histórico limitado, atualizações por ID e execução assíncrona. Medir tempo de resposta com 1.000 itens.

`core/queueManager.js:31-49` · `index.html:881-939` · `core/imageVectorService.js:46`

## PRI-01 · P1 · Metadados e logs expõem caminhos locais

Privacidade · Medição · Lote B

Todos os 187 quadros da amostra pública da dev têm caminhos absolutos. Logs em Downloads não têm política de rotação.

**Aceite proposto** — Exportar IDs e coordenadas, revisar amostras e perfis, limitar e anonimizar logs. Procurar caminhos absolutos nos artefatos.

`infra/spritesheetGenerator.js:89-103` · `infra/logger.js:6-29`

## SEG-01 · P1 · Código remoto tem acesso à ponte local

Privacidade · Inspeção · Lote B

A janela carrega um script de terceiros, não define CSP e os handlers aceitam dados pouco validados. Nenhum ataque foi executado.

**Aceite proposto** — Remover recursos remotos, definir CSP, restringir navegação e validar remetente, nomes, opções e destinos no processo principal.

`index.html:6-10,920-925` · `preload.js:6-28` · `main.js:163-241`

## SEG-02 · P1 · O runtime perdeu suporte e há alertas no npm

Distribuição · Medição · Lote B

Electron 39.2.4. A auditoria de produção sinalizou seis pacotes, um crítico. gm é transitivo e descontinuado.

**Aceite proposto** — Atualizar por grupos, inventariar o pacote efetivo e tratar alertas aplicáveis. Garantir que o PDF continue funcionando.

`package.json:31-50` · `package-lock.json:4399` · `core/pdfConversionService.js:13`

## GIT-01 · P1 · O GitHub não reproduz a versão local

Distribuição · Medição · Lote A

6 modos na main, 8 na dev e 17 locais. Quatro módulos novos estão sem commit e três executáveis ultrapassam o limite do GitHub.

**Aceite proposto** — Preservar as mudanças de forma seletiva. Criar manifesto dos motores e reconstruir em checkout limpo.

`package.json:6-21` · `infra/binaryPaths.js:17-47`

## QA-01 · P1 · Os testes dão sinais contraditórios

Distribuição · Ensaio · Lote A

npm test falha sem testar. A suíte MVP terminou com código 0 mesmo com falha no MP3. Um teste grava a configuração do aplicativo.

**Aceite proposto** — Usar perfis temporários, asserções sobre arquivos e CI Windows. Forçar um erro conhecido e comprovar que a CI falha.

`package.json:6-21` · `samples/test-mvp-conversions.js:58-80` · `samples/test-config.js:19-33`

## PKG-01 · P1 · Instalador sem assinatura ou inventário consolidado

Distribuição · Medição · Lote D

O instalador e o executável indicam NotSigned. O pacote inclui perfil do LibreOffice e múltiplos motores com termos próprios.

**Aceite proposto** — Conferir licença e origem de cada motor, excluir perfis, assinar e verificar o instalador final em ambiente limpo.

`package.json:52-87` · `dist/latest.yml`

## PKG-02 · P2 · Dois caminhos guardam os mesmos binários

Distribuição · Medição · Lote B

15.444 arquivos idênticos ocupam 1,60 GB extras. A árvore também inclui ferramentas de outras plataformas e amostras.

**Aceite proposto** — Unificar a resolução antes de remover a cópia. Medir novamente pacote e instalação, incluindo o ícone.

`package.json:58-69` · `infra/binaryPaths.js:17-47` · `core/pdfConversionService.js:19-49`

## ARQ-01 · P2 · Regras duplicadas já divergem

Manutenção · Inspeção · Lote C

Há 17 modos e 14 entradas no tipo documentado. Dois serviços de configuração escrevem o mesmo JSON. Filtros, opções e motores estão espalhados.

**Aceite proposto** — Definir catálogo de operações e um serviço de configuração. Verificar paridade entre catálogo, interface, IPC e fila.

`core/taskTypes.js:21-40` · `core/configService.js:6-29` · `infra/configService.js:14-60`

## DOC-01 · P2 · A documentação descreve uma versão antiga

Manutenção · Inspeção · Lote D

README chama a tela de estática, tem bloco de comandos aberto e descreve preferências e destinos inconsistentes. A configuração atual requer motores locais.

**Aceite proposto** — Documentar versões, instalação, destinos, limitações e primeira conversão. Validar o passo a passo em outra máquina.

`README.md:19-74` · `docs/03-plano-testes-mvp.md:31-75`
