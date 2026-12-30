# Jornadas de uso e qualidade da interface

**Decisão sugerida.** Priorizar o caminho entre escolher arquivos e conferir a saída. Na simulação, foi possível enviar um PNG para a operação DOCX → PDF e continuar vendo “Processando na fila...” depois de uma falha. A pessoa precisa saber o que será convertido, o que aconteceu e onde encontrar o resultado.

Esta revisão compara o código local com o commit `0d29544`. As contagens vêm do código e da compilação de CSS. As simulações exercitam a lógica em memória. Os cinco perfis e as metas de uso são hipóteses para validar com pessoas.

## Cinco jornadas para testar

| Perfil e tarefa | Obstáculo identificado no código | Critério de aceite proposto |
| --- | --- | --- |
| **Iniciante** quer enviar uma foto como JPG de 1024 px. | O arraste pode deixar o botão desativado. A tela só informa a quantidade selecionada. “Abrir” aparece ao passar o mouse e mostra a pasta. | Com um PNG de 2048 × 1536, obter um JPG de 1024 × 768, localizar a saída e manter o original. Repetir por clique e arraste. |
| **Criador de jogos** quer uma spritesheet de 16 quadros para uma grade 4 × 4. | O serviço extrai o vídeo inteiro. O JSON expõe caminhos locais. Na volta para vídeo, o FPS do JSON prevalece sobre o campo da tela. | Usar 120 quadros numerados. Conferir 16 quadros em ordem, grade 4 × 4 e JSON sem caminhos pessoais. Mover o par PNG e JSON para outra pasta e validar a velocidade escolhida na reconstrução. |
| **Assistente de escritório** organiza comprovantes e exporta planilhas. | Falta uma lista para revisar a ordem das páginas. O filtro XLSX aceita qualquer extensão e entradas de mesmo nome podem disputar o destino. | Adicionar páginas 3, 1 e 2 e gerar um PDF em ordem 1, 2 e 3. Converter duas planilhas homônimas com conteúdos distintos, preservar as duas saídas e repetir sem rede. |
| **Editor de conteúdo** quer um GIF HD para uma apresentação. | O preset indica 15 fps, mas o formulário envia 12. Verificar apenas se o arquivo existe deixaria passar a regressão. | Converter um vídeo de 2 segundos a 30 fps. Conferir 720 px de largura, cerca de 30 quadros e duração próxima de 2 segundos. Repetir depois de alternar a operação e reiniciar o aplicativo. |
| **Pessoa que usa teclado e leitor de tela** processa três arquivos, um deles corrompido. | A área de seleção exige ponteiro, a maioria dos campos não tem rótulo associado e o erro aparece como ponto vermelho. | Usar Tab, Enter e Espaço com o Narrador do Windows. Ouvir o resumo de dois sucessos e uma falha, localizar os resultados e repetir só a falha. Conferir foco e leitura com escala de 150%. |

## Evidências reproduzidas na lógica

Executei o JavaScript de [index.html](../../index.html) e [preload.js](../../preload.js) em Node com `vm`, elementos da página e IPC simulados. Usei os mesmos eventos e entradas sintéticas nas duas versões. As verificações cobrem mensagens, campos e parâmetros enviados à fila. A janela Electron, o Narrador e a qualidade dos arquivos finais exigem validação própria.

| Verificação | Commit `0d29544` | Pasta local |
| --- | --- | --- |
| Operações no seletor, por contagem do HTML | 8 | 17 |
| Escolher JPG, largura 1024 e qualidade 87 manualmente | Envia `{}` | Envia os três valores corretos |
| Cancelar o seletor sem escolher arquivos | Mantém “Selecionando...” | Limpa o aviso |
| Selecionar GIF HD com os campos iniciais | Envia 720 px e 15 fps | Envia 720 px e 12 fps |
| Soltar um arquivo sem a propriedade `path`, com caminho obtido pelo preload | Botão desativado | Botão desativado |
| Receber falha de conversão com motivo informado | Motivo ausente da linha | Motivo ausente da linha |

**Preservar os ganhos locais e corrigir o GIF.** No commit, a tela enviava diretamente as opções do preset. A versão local sobrepõe os campos manuais. Como [a aplicação do preset](../../index.html#L816-L855) não preenche GIF, o [valor inicial de 12 fps](../../index.html#L280-L285) substitui os 15 fps [durante o envio](../../index.html#L1035-L1056). Dos 21 presets locais testados com campos iniciais, só o GIF HD divergiu dos valores declarados no envio. A execução de cada motor ainda precisa confirmar que respeita as opções recebidas.

### Outros experimentos na pasta local

| Estímulo simulado | Resultado observado | Correção proposta |
| --- | --- | --- |
| Soltar um arquivo cujo caminho o preload consegue resolver | O [preload emite o evento](../../preload.js#L37-L58), mas a [tela consulta outra propriedade](../../index.html#L1011-L1023). | Consumir o evento nativo e compartilhar a validação com o seletor. |
| Selecionar uma imagem e trocar para DOCX → PDF | “Pronto para converter” continua visível e o PNG segue para a fila. | Revalidar ao trocar a operação e antes de iniciar. Mostrar incompatíveis e permitir removê-los. |
| Disparar dois envios antes de o primeiro retornar | Duas solicitações iguais chegam à ponte. | Bloquear novo envio durante a confirmação e preservar a seleção se houver erro. |
| Emitir `task-failed` e depois `idle` | A barra mantém “Processando na fila...”. | Consumir [motivo e encerramento](../../main.js#L261-L279), atualizar totais e oferecer nova tentativa. |
| Limpar a fila e receber uma conclusão tardia | O contador volta de zero para um e a barra mantém “Fila limpa.” | Separar “Limpar concluídas” de “Cancelar pendentes”. Manter tarefas em andamento visíveis. |
| Restaurar conjuntos de opções em sete modos com campos | Seis perderam algum valor. Só áudio preservou todos os valores testados. | Testar salvar, reabrir e reenviar cada conjunto. Incluir largura da imagem, FPS, nomes, colunas e remoção de áudio. |
| Salvar preferências de imagem e depois GIF com disco simulado | Consultar imagem devolve `null`. O [serviço](../../core/configService.js#L80-L114) guarda um único conjunto. | Salvar por operação e migrar o registro antigo, conforme o [comportamento descrito](../../README.md#L65-L74). |

## Design e acessibilidade

1. **Tornar a tarefa principal visível.** Mostrar nome, formato e destino antes do envio. Para imagens agrupadas, permitir revisão da ordem e remoção individual. Após concluir, exibir “Mostrar na pasta” e a quantidade de saídas. Mostrar o total do lote separadamente do número de itens pendentes.
2. **Exibir apenas ajustes com efeito.** Dos 17 modos, 10 oferecem apenas “Personalizado” e 9 desses não têm campos de ajuste. Esconder o seletor vazio. Em SVG, retirar as opções de WebP, PNG e JPG que [a fila ignora](../../core/queueManager.js#L108-L112). Ajudar com exemplos de tamanho e qualidade antes de apresentar siglas como CRF.
3. **Dar acesso por teclado e texto.** Há 21 campos e só um rótulo associado por `for`. Tornar a [área de seleção](../../index.html#L492-L525) um botão nativo, associar os rótulos, manter foco visível e anunciar o resumo em uma região de status. Exibir o estado em palavras junto à cor. Preservar o foco ao [atualizar as linhas](../../index.html#L895-L939).
4. **Garantir os estilos sem rede.** A [tela carrega recursos externos](../../index.html#L6-L10). Compilei em memória as classes dos atributos `class` do HTML estático com o Tailwind instalado. Excluí os marcadores `group`, `drop-zone` e `custom-scrollbar`. O [CSS de entrada atual](../../styles/input.css#L3-L5) gerou seletores para 58 de 162 utilitários. Com a importação completa de `tailwindcss`, obtive 162 de 162. Empacotar o CSS com o tema e fonte local ou do sistema. Conferir contraste, zoom e posicionamento também sem rede. A contagem de seletores não mede a aparência.

## Rubrica de validação proposta

Em cada jornada, registrar o método de entrada, o tempo até localizar o resultado, os pedidos de ajuda e a evidência de saída. Usar arquivos sintéticos e uma pasta isolada. Dar de zero a dois pontos em cada coluna.

| Pontos | Seleção e configuração | Resultado conferido | Compreensão e recuperação |
| --- | --- | --- | --- |
| 0 | Não consegue iniciar ou envia a entrada errada | Arquivo incorreto, ausente ou sobrescrito sem aviso | Não localiza a saída ou não identifica a falha |
| 1 | Precisa de ajuda ou de uma nova tentativa | Obtém o resultado após correção manual | Só encontra o resultado ou a causa com ajuda |
| 2 | Conclui a seleção sem ajuda | Atende aos critérios da jornada na primeira execução | Entende o resumo e consegue agir sem ajuda |

**Meta inicial para um piloto.** Testar com cinco iniciantes e observar se pelo menos quatro completam a primeira jornada em até um minuto sem ajuda. Para os demais perfis, observar primeiro onde ocorre a dificuldade e repetir o mesmo roteiro após a correção. Uma perda de arquivo ou um resultado incorreto indicado como sucesso bloqueia a aprovação daquela jornada, independentemente da pontuação.

## Decisões que merecem um experimento

- **Ordem da seleção.** Oferecer destinos compatíveis após escolher o arquivo pode ajudar iniciantes. Quem repete lotes pode preferir escolher a operação primeiro. Comparar o tempo da primeira e da quinta conversão mantendo as duas entradas disponíveis.
- **Prévia de spritesheet.** Uma grade reduzida sob demanda ajuda a conferir a ordem. Medir tempo, memória e espaço temporário antes de ampliá-la. O [motor atual extrai todos os quadros](../../core/videoSpritesheetService.js#L57-L87) e o [JSON inclui os caminhos de origem](../../infra/spritesheetGenerator.js#L89-L103).
- **Histórico e privacidade.** Preservar os ajustes por operação pode atender à repetição diária sem guardar nomes de documentos. Só acrescentar histórico de arquivos após verificar a necessidade em computadores compartilhados.
