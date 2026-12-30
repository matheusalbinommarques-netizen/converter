# Referências de design para o Converter

**Direção recomendada** — organizar a janela em torno do lote atual. A pessoa deve conseguir ver quais arquivos selecionou, o que será gerado e onde o resultado será salvo antes de iniciar. A marca aparece uma vez, no alto da navegação lateral. A área principal fica disponível para o trabalho.

Esta pesquisa compara seis aplicativos desktop a partir de páginas e manuais oficiais. As propostas para o Converter são decisões de design a validar. As referências documentam fluxos e elementos visuais. Não houve teste cronometrado dos outros aplicativos.

## O que aproveitar de cada produto

| Referência primária | Padrão documentado | Aplicação no Converter |
| --- | --- | --- |
| [Permute 4](https://software.charliemonroe.net/permute/) | A fila aceita arquivos soltos na janela. O produto apresenta perfis de formato, menu de ações e editores de corte próprios. | Receber arquivos no centro, sugerir destinos compatíveis e reservar os ajustes especializados para a operação selecionada. Deixar o arquivo visível enquanto se escolhe o formato. |
| [ImageOptim](https://imageoptim.com/howto.html) | A janela vazia aceita arraste ou clique no botão de adição. Um símbolo ao lado do nome distingue processamento, conclusão e arquivo que já estava otimizado. A ferramenta altera os arquivos de origem. | Usar a mesma área para receber e listar itens. Combinar ícone e texto na linha. Manter confirmação explícita antes de converter e salvar uma nova saída para proteger o original. |
| [Shutter Encoder](https://www.shutterencoder.com/documentation/) | Permite procurar uma função pelas primeiras letras. Mostra o espaço disponível na área de destinos e oferece acesso ao registro técnico a partir do progresso. | Filtrar as operações por termos como “MP3” e “extrair áudio”. Exibir a pasta de saída junto da ação principal. Em caso de erro, mostrar uma orientação curta e deixar o diagnóstico em “Ver detalhes”. |
| [Adobe Media Encoder](https://helpx.adobe.com/media-encoder/desktop/encoding-quick-start-and-basics/overview-media-encoder-user-interface.html) | Separa a fila, os perfis e a execução. A codificação exibe miniatura e progresso por saída. Há perfis organizados por finalidade e pastas recolhíveis. | Resumir o lote no rodapé e oferecer a fila detalhada na lateral. Nomear os perfis pela finalidade e pelos valores reais, como “GIF para apresentação · 720 px · 15 fps”. Evitar vários painéis permanentes em janelas pequenas. |
| [PowerToys Image Resizer](https://learn.microsoft.com/en-us/windows/powertoys/image-resizer) | A seleção pode começar no Explorador. O aplicativo distingue encaixe proporcional, corte e distorção. Os perfis de tamanho podem ser editados. | Explicar o efeito dos controles antes da conversão. Para imagens, indicar “Mantém a proporção” e “Sem ampliar” quando corresponder ao motor. Mostrar as dimensões previstas quando os dados forem conhecidos. |
| [Raycast](https://manual.raycast.com/action-panel) | As ações variam com o item selecionado. O painel reúne comandos relacionados e exibe os atalhos à direita. A ação principal aparece primeiro. | Manter “Mostrar na pasta” ou “Tentar novamente” visível na linha. Reservar o menu de ações para comandos menos frequentes. Exibir somente atalhos implementados. |

Os produtos adotam compromissos diferentes. O início automático do ImageOptim é conveniente para uma operação fixa. No Converter, uma seleção de imagens pode virar um PDF único ou vários arquivos WebP. A [configuração antes de iniciar a fila do Media Encoder](https://helpx.adobe.com/media-encoder/desktop/encoding-and-exporting/encode-export-video-audio.html) dá à pessoa a oportunidade de conferir essa diferença.

## Organização da janela

| Região | No primeiro uso | Durante o trabalho |
| --- | --- | --- |
| Navegação lateral | Símbolo, nome e destinos principais. Preferências globais no rodapé da lateral. | Destino ativo marcado por forma e cor. Contador da fila com descrição acessível de tarefas em andamento e pendentes. |
| Arquivos | “Adicionar arquivos” e instrução curta para arrastar. | A área de entrada vira lista. Nome, extensão, metadados disponíveis e ação de remover ficam juntos. Preservar a extensão ao abreviar nomes longos. |
| Ajustes do lote | Seletor de operação disponível para quem já sabe o que quer. | Formato, perfil e campos compatíveis. Mostrar se o ajuste vale para um item ou para todo o lote. Ao editar um perfil, refletir os valores efetivos. |
| Rodapé da área principal | Indicar como começar. | Exibir destino e resultado previsto. Usar “Converter 3 arquivos” para três conversões ou “Criar 1 PDF” quando três imagens formam um documento. Manter a ação fora da área de rolagem. |
| Fila | Estado vazio curto, sem ocupar o espaço da seleção. | Identificar a entrada, a saída e o estado de cada tarefa. Em grupos, permitir conferir a ordem das entradas e o conjunto de saídas. |

A [navegação adaptável do Windows](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/navigationview) prevê uma lateral expandida, compacta com ícones ou sobreposta. Para testar a composição, começar pelas áreas internas de **1064 × 681** e **1008 × 661** registradas na [auditoria de plataforma](../auditoria-360/plataforma.md#interface-sem-rede). Recolher a lateral antes de reduzir os campos a ponto de cortar rótulos. Se a área ainda for estreita, mostrar os ajustes em um painel que possa ser fechado e preservar o resumo do lote.

## Identidade e linguagem visual

- **Assinatura gráfica.** Explorar um símbolo de transformação legível em uma cor, com duas formas de arquivo ligadas por um recorte direcional. Conferir a silhueta em 16, 24 e 32 px. Repetir o mesmo gesto no indicador de origem e destino. Evitar que o símbolo pareça um comando de atualização ou sincronização.
- **Superfícies.** Dar à lista o maior contraste de leitura. Diferenciar lateral e ajustes por luminosidade e divisórias finas. Reservar a cor principal para ação, seleção e foco. A [orientação de cor do Windows](https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/color) recomenda parcimônia no destaque e contraste nos temas claro e escuro.
- **Tipografia.** Como ponto de partida, testar 14 px para nomes e controles, 12–13 px para informações secundárias e 20–24 px para o título da área. Usar números tabulares em tamanhos e contadores. A [orientação de tipografia do Windows](https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/typography) oferece uma opção local com Segoe UI Variable, Segoe UI e fonte do sistema como alternativas. Usar maiúscula apenas no início das frases e preservar siglas de formato.
- **Progresso.** Usar “Convertendo” com atividade indeterminada para tarefas sem percentual calculável. Mostrar “2 de 5 tarefas concluídas” quando a fila fornecer essa contagem. A [referência de progresso do Windows](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/progress-controls) distingue duração conhecida e atividade de duração incerta. Evitar estimativas fictícias de tempo e tamanho.
- **Falhas.** Usar a causa conhecida e uma ação possível. Por exemplo, “O arquivo foi movido. Selecione-o novamente.” Se a causa estiver incerta, preferir “Não foi possível converter este arquivo” com detalhes disponíveis. Diferenciar “Remover da lista”, “Limpar concluídas” e “Cancelar conversão”. Mostrar apenas ações que a aplicação consegue executar.

## Alternativas e condições de escolha

| Alternativa | Quando ajuda | Custo a verificar |
| --- | --- | --- |
| Lista central e ajustes à direita | Lotes mistos, documentos e uso frequente. É a primeira opção para prototipar. | Em janelas pequenas, testar nomes de arquivo longos e a visibilidade do destino. |
| Prévia central e lista compacta | Conferência de fotos, quadros de animação e páginas de um PDF. | Carregar a prévia sob demanda. Medir tempo e memória com arquivos grandes. |
| Lista ampla com ajustes recolhíveis | Muitos itens repetindo um perfil conhecido. | Deixar formato e pasta sempre visíveis para evitar o uso acidental de parâmetros anteriores. |

## Validação antes de adotar

1. **Abrir sem rede.** Usar estilos, ícones e fontes disponíveis localmente. Verificar a primeira execução com cache vazio e rede bloqueada. Avaliar separadamente qualquer comunicação dos motores antes de prometer ausência de tráfego.
2. **Conferir o resultado previsto.** Selecionar três imagens e alternar entre PDF e WebP. O texto da ação e a contagem de saídas devem mudar juntos. Ao trocar para uma operação incompatível, identificar as entradas que impedem o envio.
3. **Usar apenas teclado e Narrador.** Testar inclusão, remoção, ordem e localização do resultado. Oferecer [alternativa ao arraste](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html), manter o [foco visível junto ao rodapé](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html) e [anunciar o resumo](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) sem deslocar o foco.
4. **Testar a leitura.** Conferir escalas de 100%, 125% e 150%, temas de contraste e nomes acentuados. Aplicar o [contraste mínimo de 4,5 para 1 para texto comum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) e comunicar [estados com sinais além da cor](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html).
5. **Verificar a recuperação.** Processar dois arquivos válidos e um inválido. A pessoa deve conseguir identificar a falha, localizar os dois resultados e repetir só a tarefa que falhou. Usar as [cinco jornadas da auditoria](../auditoria-360/jornadas.md) para ampliar o teste.
