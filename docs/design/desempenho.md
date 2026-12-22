# Desempenho e instalação no Windows

[Voltar ao guia visual](README.md) · [Referências de experiência](referencias.md) · [Auditoria da versão anterior](../auditoria-360/plataforma.md)

## Tamanho medido

Comparação dos dois pacotes x64 disponíveis na máquina local. MB e GB usam base decimal. As pastas incluem executáveis, bibliotecas, arquivos do aplicativo e recursos.

| Medida | Distribuição anterior | Primeira revisão visual | Revisão otimizada | Redução total |
| --- | ---: | ---: | ---: | ---: |
| Instalador NSIS | 1.209.976.006 bytes | Sem instalador | 274.967.287 bytes | **77,3%** |
| Pasta `win-unpacked` | 4.173.082.006 bytes | 2.298.130.535 bytes | 1.177.269.252 bytes | **71,8%** |
| Arquivos na pasta | 34.768 | 19.229 | 5.313 | **84,7%** |

A pasta nova ocupa cerca de **3 GB a menos**. A contagem exclui o instalador, os arquivos de desenvolvimento, os diretórios temporários, o espaço de alocação do sistema de arquivos e os dados gerados pelo usuário. O tempo de instalação e o pico de espaço temporário precisam ser medidos em outra máquina.

Os maiores componentes restantes são o LibreOffice, com 564,8 MB, e a distribuição de FFmpeg e FFprobe, com 246,3 MB. Ambos seguem disponíveis para conversão local. A versão entregue oferece todas as 17 operações sem baixar motores no primeiro uso.

## Trabalho durante o uso

| Ensaio | Antes | Depois | Alcance |
| --- | ---: | ---: | --- |
| Electron até a interface exibir a versão | 661 ms | 493 ms | Mediana de nove execuções por versão, diferença de 25,4% |
| Memória privada dos processos do Electron | 148,8 MiB | 142,0 MiB | Soma dos quatro processos na mesma etapa, sem conversão |
| Carregar e criar a fila | 150,10 ms | 6,06 ms | Mediana de nove processos novos de Node.js 24.18.0 por versão |
| Aumento de memória residente ao criar a fila | 11,40 MiB | 0,53 MiB | Mesmo trecho no Node.js, incluindo os módulos carregados |
| Spritesheet de 61 quadros para MP4 | 519,55 ms | 103,73 ms | Mediana de três execuções por versão com FFmpeg 6.1.1, 24 fps |

A abertura foi medida no Windows com Electron 39.2.4 de desenvolvimento, perfis novos, janela oculta, aceleração gráfica desligada e verificação de `#version` após `did-finish-load`. Cada par comparou a revisão visual intermediária com o código já otimizado para carregar a fila sob demanda. O código da janela era o mesmo nesse ensaio, realizado antes dos últimos controles de comparação e pausa. O resultado indica o efeito na inicialização, sem medir a primeira janela visível do executável final ou o pico de memória durante uma conversão.

| Medição de abertura em ms | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Intermediária | 5675 | 628 | 715 | 611 | 784 | 776 | 601 | 661 | 581 |
| Com carregamento sob demanda | 632 | 435 | 595 | 428 | 493 | 590 | 422 | 604 | 440 |

A folha sintética usada no ensaio de vídeo tinha 1280 × 720 pixels, grade 8 × 8 e quadros de 160 × 90. O filtro `untile` removeu a necessidade de 61 PNGs intermediários nesse caso. O teste conferiu a duração em quadros e a taxa de 24 fps. O instalador usa FFmpeg 9.1 compartilhado, também verificado funcionalmente. A comparação de tempo usou a mesma versão 6.1.1 nos dois lados para isolar o efeito do algoritmo.

## Pesquisa e decisões

| Fonte consultada | Decisão no aplicativo |
| --- | --- |
| [Guia de desempenho do Electron](https://www.electronjs.org/docs/latest/tutorial/performance) | Adiar a carga dos motores até a primeira operação correspondente. A fila passou de 111 módulos em cache para 3 no ensaio de inicialização. O primeiro uso de cada motor ainda paga seu custo de carregamento. |
| [Arquivos ASAR no Electron](https://www.electronjs.org/docs/latest/tutorial/asar-archives) e [configuração do electron-builder 26](https://www.electron.build/v26/docs/configuration/) | Agrupar o JavaScript e os recursos da janela, manter as bibliotecas nativas acessíveis e limitar os idiomas da distribuição do Electron a português brasileiro e inglês americano. |
| [Instalador NSIS](https://www.electron.build/v26/docs/nsis/) | Gerar um instalador x64 assistido, com escolha do diretório, sem publicação. A montagem inclui os motores que eram copiados duas vezes. Agora há uma única árvore de recursos de cada motor. |
| [FFmpeg para Windows](https://ffmpeg.org/download.html) e [distribuições Gyan](https://www.gyan.dev/ffmpeg/builds/) | FFmpeg e FFprobe usam as mesmas DLLs, sem FFplay. O [script de preparação](../../scripts/prepare-media.cjs) fixa versão e verificação SHA-256. |
| [Operações de cache do Sharp](https://sharp.pixelplumbing.com/api-utility/) e [saída de imagens](https://sharp.pixelplumbing.com/api-output/) | Limitar o cache de operações na prévia e evitar manter arquivos abertos no Windows. A comparação comprime uma cópia no disco e mede o resultado. O limite de cache não é um teto para o consumo total de RAM. |
| [Intersection Observer](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API) e [content-visibility](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/content-visibility) | Pedir apenas as miniaturas visíveis, no máximo duas por vez. Linhas fora da tela podem adiar a renderização. A lista continua mantendo seus dados enquanto o lote existir. |
| [Comparação de compressão no Squoosh](https://web.dev/learn/images/jpeg) e [fila do Adobe Media Encoder](https://helpx.adobe.com/media-encoder/desktop/encoding-and-exporting/encode-export-video-audio.html) | Dar uma forma visual de avaliar tamanho e qualidade antes de salvar. Separar as ações de pausar novos trabalhos, cancelar uma entrada e repetir uma falha. |

A geração de SVG usa a imagem incorporada diretamente e dispensa ImageMagick. Imagens para PDF usam Sharp e pdf-lib. A renderização das páginas é feita em uma execução do Ghostscript por documento. O pacote evita GraphicsMagick, utilitários de exemplo, temas inativos, ajuda local, instaladores internos e arquivos de sinônimos do LibreOffice. Mantém as tabelas de hifenização e o processamento de documentos. Convém comparar paginação, fontes e fórmulas em uma coleção maior de documentos reais antes de uma distribuição externa.

## Verificação do pacote

- `npm test` passou em 33 testes. `npm run test:ui -- --bundle` carregou os recursos do ASAR no Electron, com os diálogos de arquivo e pasta substituídos por dados temporários. A verificação abrangeu 820 × 600, 1024 × 700 e 1280 × 820, busca, perfil, reordenação, tamanho previsto, pausa, retomada, erro, repetição individual e limpeza do histórico sem remover as saídas.
- Um ensaio separado em Node extraiu o ASAR temporariamente e restringiu a resolução dos módulos de produção à distribuição. As 17 operações passaram com entradas sintéticas. Foram carregados 250 módulos do pacote. O ensaio confirmou os caminhos de FFmpeg, FFprobe, LibreOffice, Ghostscript e da DLL do Ghostscript. Um PDF de 12 páginas foi exportado em ordem.
- O instalador contém um arquivo 7z de 274.371.563 bytes. O teste de integridade verificou os 5.313 arquivos. Os 32 arquivos de interface e código conferidos no ASAR correspondem às fontes locais. O instalador não foi executado no computador do usuário.
- O pacote de teste local mantém a versão 1.0.0 e não tem assinatura digital. O SHA-256 do instalador é `D76D6BF72366E5640BF9C417A836F20EF69C72000FD73327C4FBEEE7D9B85D7B`. A assinatura, a revisão das licenças de redistribuição, a instalação e desinstalação em Windows limpo, o arraste nativo pelo Explorador e a verificação com Narrador ainda estão pendentes para uma publicação.
