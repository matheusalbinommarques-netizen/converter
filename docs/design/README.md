# Universal Converter em uso

[Pesquisa comparativa](referencias.md) · [Desempenho e instalação](desempenho.md) · [Projeto](../../README.md)

![Tema claro](claro.png)

A nova interface mantém o nome Universal Converter. O ícone de duas setas também identifica a ação principal. O violeta sinaliza seleção e ações, o verde indica conclusão e o vermelho acompanha falhas. Ícones e textos distinguem os estados mesmo quando a cor passa despercebida.

O [símbolo vetorial](../../logo/converter.svg), o [ícone do Windows](../../logo/converter.ico), a [ilustração de arquivos](../../ui/assets/files.svg), a [fonte Inter](../../ui/assets/Inter-LICENSE.txt) e os [ícones Lucide](../../ui/assets/Lucide-LICENSE.txt) acompanham o aplicativo. A janela não precisa baixar estilos, fontes ou scripts.

## Seleção e ajustes

O fluxo começa pelos arquivos ou pela ferramenta. Se você ainda não escolheu uma operação, a seleção sugere uma compatível. Os quatro atalhos abrem o seletor com ajustes prontos para converter imagens em WebP, extrair MP3, reunir imagens em PDF ou criar GIFs. A [busca](catalogo.png) aceita nomes, ações e extensões.

![Três imagens selecionadas, com prévias e controles de ordem](lote.png)

O botão muda de acordo com o resultado. As três imagens acima geram três arquivos WebP. Em **Imagens para PDF**, elas passam a formar três páginas de um documento, na ordem escolhida. O valor à direita do resumo corresponde ao tamanho das entradas.

## Adicionar pastas e renomear

Use **Adicionar pasta** ou arraste a pasta do Explorer. Escolha se quer incluir subpastas e clique em **Ler pasta**. Cancelar durante a leitura mantém a seleção anterior. Ao terminar, confira os totais de arquivos aceitos, repetidos e ignorados. Para pastas mistas, escolha a ferramenta antes de importar.

![Prévia de três nomes numerados](destino.png)

Em **Destino**, escolha a pasta e combine prefixo, nome original, sufixo e numeração. As colisões aparecem na lista. Escolha entre numerar a cópia ou interromper o item em conflito. Ambos preservam o arquivo existente. A sequência segue a ordem do lote. Uma folha e seu JSON ficam com a mesma numeração.

## Fluxos e monitoramento

Em **Converter imagem**, escolha o formato e informe a largura máxima. Em **Destino**, ajuste o padrão de nome. Abra **Fluxos**, dê um nome e salve. **Executar lote** usa as imagens selecionadas e o destino atual. O fluxo redimensiona sem ampliar, converte e renomeia. Em **Atividade**, uma falha identifica a etapa. Os ajustes ficam salvos sem caminhos de entrada ou saída.

![Fluxo para WebP de 128 px com monitoramento ativo](fluxos.png)

Em **Monitorar pasta**, escolha uma entrada e uma saída independentes. Uma pasta não pode ficar dentro da outra. O monitor considera imagens novas ou modificadas diretamente na pasta enquanto o aplicativo estiver aberto. Aguarda estabilidade por pelo menos 2,5 segundos e verifica no Windows se o arquivo está liberado para leitura sem outro gravador. **Pausar** suspende novos envios. Ao retomar, os arquivos que chegaram durante a pausa também entram na fila. **Parar** encerra a sessão e mantém os itens já enviados.

## Meus perfis

Em **Converter imagem**, escolha WebP, largura de 1.920 px e qualidade de 85%. Abra **Meus perfis**, clique em **Salvar ajustes atuais** e dê um nome ao perfil. Marque **Fixar nas conversões rápidas** para ele aparecer junto aos atalhos. O perfil fica disponível ao reabrir o aplicativo, sem guardar arquivos de entrada ou destino.

![Perfil fixado com os ajustes para o site](favoritos.png)

Para mudar os valores, aplique o perfil, ajuste os campos, volte a **Meus perfis** e escolha **Editar** e **Substituir pelos ajustes atuais**. Você também pode renomear, desafixar ou excluir o perfil. Os perfis padrão continuam disponíveis.

## Comparação antes de salvar

![Imagem original e versão em WebP com divisor móvel](comparacao.png)

A ação **Comparar** usa o mesmo conversor e os mesmos ajustes da exportação. A divisão central se move com o mouse ou com as setas do teclado. Os tamanhos vêm dos arquivos reais. As imagens na tela são redimensionadas para caber na janela. A prévia cria uma cópia temporária e a remove ao concluir o cálculo. Altere largura e qualidade na própria comparação. A última prévia válida define os parâmetros da exportação. Com uma imagem selecionada, alterne entre **Prévia** e **Lista** na área central.

Essa função atende imagens estáticas de até 24 megapixels. A restrição limita o custo da prévia e não altera a conversão comum. Para WebP animado, mantenha WebP se quiser preservar os quadros. PNG e JPG exportam o primeiro quadro.

Em **JPG**, escolha a cor em **Fundo das áreas transparentes**. O padrão é branco. A prévia e a exportação usam a mesma cor. PNG e WebP mantêm a transparência.

## Tamanho e metadados

![Perfil Otimizar para web e tamanho medido no resultado](otimizar.png)

- Em **Converter imagem**, escolha o perfil **Otimizar para web** e ajuste a meta em KB. O aplicativo mede os arquivos gerados e busca uma combinação de largura e qualidade dentro dos limites. Se o resultado ainda ultrapassar a meta, a prévia e a atividade avisam. O PNG conserva a saída sem quantização.
- **Manter metadados** fica desligado por padrão. A rotação é aplicada aos pixels antes de remover EXIF e GPS. Ao ligar essa opção, dados de localização podem acompanhar a imagem.
- Em **Converter vídeo**, escolha a meta em MB em **Avançado**. Ela substitui o CRF e desconta a reserva de áudio. A atividade informa o tamanho final e eventuais alertas.
- Em **Reduzir PDF**, escolha **Enviar por e-mail** ou defina o tamanho máximo. A compressão pode reduzir a nitidez de imagens. Confira o resultado na pasta e compare os tamanhos em **Atividade**.

## Organizar PDFs

![Dois documentos e um intervalo de três páginas](paginas.png)

Escolha **Organizar PDFs**, adicione os documentos em ordem e arraste as miniaturas para reposicionar páginas. Também é possível usar os botões com setas ou focar uma página e pressionar **Alt + ←** ou **Alt + →**. Os campos **De** e **Até** selecionam um intervalo inclusivo na nova ordem. Para dividir um documento, exporte um intervalo por vez. O original permanece no disco.

## Conferir uma spritesheet

Em **Spritesheet para vídeo**, selecione uma folha PNG ou WebP. O aplicativo lê o JSON de mesmo nome na pasta da imagem e mostra a grade sobre a prévia. Sem JSON válido, escolha **Colunas e linhas** ou **Tamanho em px** e informe os dois valores. A grade precisa dividir a imagem sem sobras.

Uma folha de 256 × 256 px com quatro colunas e quatro linhas produz 16 quadros de 64 × 64 px. Se a última célula estiver vazia, informe 15 em **Quadros usados**. A área escurecida fica fora do vídeo. Com o campo de velocidade vazio, vale o FPS do JSON ou, na ausência dele, 12 fps.

Em um lote, use **Grade** na linha da imagem para conferir cada folha. Os ajustes manuais se aplicam ao conjunto. Para usar os dados individuais de cada JSON, restaure os ajustes e deixe os campos vazios. Se alguma grade for incompatível, o aplicativo avisa antes de enviar o lote.

Use **Reproduzir** para conferir o movimento, pause e avance um quadro por vez. O último quadro volta ao primeiro. Ajustar o FPS altera a prévia e a velocidade do vídeo.

![Reprodução de uma grade incompleta](previa-grade.png)

## Recortar vídeo e áudio

Abra um arquivo em **Converter vídeo**, **Vídeo para GIF**, **Extrair áudio do vídeo** ou **Converter áudio**. Arraste sobre a faixa para definir o trecho ou posicione o player e marque o início e o fim. Para ajustes finos, informe os segundos em **Básico**. Deixar o fim vazio usa toda a duração restante. Use **Reproduzir trecho** para conferir os limites.

![Intervalo marcado na prévia de vídeo](corte-video.png)

![Seleção na forma de onda do áudio](corte-audio.png)

O recorte em lote aplica os mesmos tempos a cada entrada. Formatos de áudio comprimido podem incluir alguns milissegundos de preenchimento. **Tentar GPU para H.264** é opcional. Em caso de falha do codificador, o aplicativo tenta concluir com a CPU. Veja as [medições](../desempenho-p3.md).

## Ferramentas para criação

- **GIF para spritesheet** guarda transparência, ordem e duração individual em milissegundos no PNG e JSON. A reprodução da grade para vídeo usa FPS constante. **Exportar quadros de GIF** salva PNGs numerados.
- **Ampliar pixel art** aplica uma escala inteira. O recorte remove as bordas totalmente transparentes e o JSON inclui o deslocamento na escala de saída.
- **Criar atlas de texturas** reúne as imagens em um PNG e um JSON de quadros para Phaser. Ajuste o espaço entre as texturas e mantenha o par de arquivos junto.
- **Gerar ICO e favicons** cria um ICO com sete resoluções e dez PNGs de 16 a 512 px.
- **Vetorizar contornos** gera caminhos monocromáticos editáveis. Ajuste o detalhe e o limiar de brilho na prévia. Para preservar todas as cores do bitmap incorporado, use **Imagem para SVG**.

## Tornar um PDF pesquisável

Use **Reconhecer texto em português** para um PDF digitalizado. Comece com 200 dpi e confira os termos pesquisando no leitor de PDF. A exportação rasteriza as páginas, por isso guarde o original. O reconhecimento é local e pode juntar palavras ou trocar caracteres.

## Controle da fila

![Tarefas concluídas e uma imagem de teste inválida](atividade.png)

- **Pausar fila** deixa a conversão em andamento terminar e segura as próximas. Você pode pausar antes de preparar vários lotes e retomá-los juntos. **Cancelar** remove uma tarefa pendente ou interrompe a conversão em andamento. Algumas operações precisam encerrar a etapa atual. Ao começar a salvar os resultados, o botão deixa de aparecer.
- Nos vídeos de duração conhecida, o progresso acompanha o tempo processado. A estimativa aparece quando há dados suficientes. As outras tarefas mostram a etapa atual.
- Cada lote mostra tarefas finalizadas, duração e tamanhos disponíveis. A economia ou o aumento considera apenas entradas convertidas com sucesso. Use **Ver pasta** para localizar o resultado e **Repetir falhas** para criar um lote com as entradas que falharam.
- **Mostrar na pasta** localiza o resultado. Em conversões com múltiplas saídas, **Ver saídas** abre a lista de arquivos gerados. Cada tarefa registra tempo e, quando disponível, tamanho total.
- **Tentar novamente** reaplica os parâmetros à entrada original. Para corrigir os parâmetros, faça outra seleção no conversor. O diagnóstico técnico fica nos detalhes.
- **Limpar finalizadas** remove os registros da sessão. Os arquivos continuam no disco. Se você escolher **Fechar ao terminar**, o aplicativo retoma a fila pausada e espera sua conclusão.

## Preferências e recuperação

**Processamento de imagens** permite escolher de uma a quatro imagens simultâneas. Com mais processos, monitore o uso de memória. A fila espera os itens anteriores antes de iniciar uma composição.

A integração opcional com o **Explorer** cadastra ações por extensão e perfis fixos para a conta atual do Windows. Ao abrir uma seleção, revise os arquivos e os ajustes antes de converter. Desative o menu em Preferências para remover as entradas.

Após uma interrupção, **Retomar pendentes** reenvia apenas os itens que estavam aguardando. Use **Revisar** nas interrompidas e confira se houve publicação de resultados. Para PDFs reorganizados, confira a ordem das páginas novamente. **Descartar recuperação** apaga os dados salvos para retomada e mantém os resultados.

Em **Preferências → Atualizações**, escolha **Verificar agora** ou habilite a busca e o download automáticos no GitHub. A opção vem desligada. É possível adiar por um dia. Para instalar, conclua a fila, pare o monitoramento e confirme. A beta sem assinatura bloqueia a atualização. Consulte o [roteiro de distribuição](../validacao-windows.md).

## Aparência e teclado

Em **Preferências**, escolha o [tema escuro](escuro.png), recolha o menu ou desligue a memória de ajustes. A navegação se compacta automaticamente em janelas estreitas. A [janela de 820 × 600](compacto.png) mantém o destino e o botão de conversão acessíveis. Os campos adicionais de operações com muitos parâmetros têm rolagem própria.

| Ação | Atalho |
| --- | --- |
| Selecionar arquivos | Ctrl + O |
| Buscar uma conversão | Ctrl + K |
| Confirmar a conversão | Ctrl + Enter |
| Abrir o conversor | Ctrl + 1 |
| Ver atividade | Ctrl + 2 |
| Abrir ajuda | F1 |
| Fechar uma caixa de diálogo | Esc |

As capturas são da interface no Electron com dados sintéticos. Para reproduzir a verificação, use `npm run test:ui` ou `npm run test:ui -- --bundle` depois da compilação. O teste imprime o caminho do perfil temporário. A [comparação das referências](referencias.md) distingue sugestões de pesquisa e comportamentos implementados.
