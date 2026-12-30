# Código, GitHub e distribuição para Windows

**Recomendação de lançamento** — Preservar a versão local como base de trabalho. Suspender a distribuição pública da 1.0.0 até corrigir a perda de arquivos, reconstruir o pacote a partir de um commit e validá-lo em Windows limpo. A auditoria examinou o pacote existente, sem instalar o executável.

## O que está publicado

Consulta de 22/12/2026 UTC. [O repositório público](https://github.com/matheusalbinommarques-netizen/converter) tem duas branches. As pontas remotas foram confirmadas com `git ls-remote`. O número de operações vem do seletor e do encaminhamento da fila. Ele mede cobertura de interface.

| Base | Modos | Diferença relevante |
| --- | --- | --- |
| [main · 6941a36](https://github.com/matheusalbinommarques-netizen/converter/tree/6941a360f6da4f0488e16f26e509212645b099ac) · 01/12/2025 | 6 | Branch padrão. Imagem, MP3, GIF e três fluxos de spritesheet. Sem comando de distribuição. |
| [dev · 0d29544](https://github.com/matheusalbinommarques-netizen/converter/tree/0d29544964307ac013a3f9dc8269e5544f1ed572) · 03/12/2025 | 8 | Acrescenta as duas direções de PDF e imagem, amostras, estilos e binários GM e GS. Sem comando de distribuição. |
| Pasta de trabalho sobre dev | 17 | Acrescenta seis operações de documentos, SVG, áudio e vídeo. Inclui empacotamento NSIS, novo layout e serviços sem commit. |
| `dist/win-unpacked` · metadados 04/12/2025 | 17 | As 23 unidades comparadas em `main.js`, `preload.js`, `index.html`, `core` e `infra` são idênticas à pasta de trabalho por SHA-256. |

- `git rev-list --left-right --count origin/main...dev` deu **1 e 9**. O commit exclusivo da main é o merge do [PR 1](https://github.com/matheusalbinommarques-netizen/converter/pull/1). A main local, `e2b0f51`, está seis commits atrás da remota. Uma troca direta para a main perderia de vista o trabalho recente.
- Antes dos relatórios havia **10 arquivos rastreados modificados, 2 exclusões e 15.192 arquivos novos**. Desses novos, 15.185 ficam em `bin`. Os demais são quatro módulos JS e três arquivos de marca e build. Só versionar o diff dos arquivos rastreados deixaria imports sem destino.
- Na consulta havia um PR fechado e nenhum aberto, nenhuma issue encontrada, nenhum workflow, tag ou release. A API marcou as duas branches como desprotegidas e retornou zero conjuntos de regras. Isso descreve a consulta, sem avaliar permissões de terceiros.
- A amostra `samples/input/video_sample_sheet.json` da dev já contém caminhos absolutos nos **187 de 187 quadros**. Substituir a amostra por geração determinística com dados fictícios e revisar o que ficou público. A remoção futura na ponta da branch preserva conteúdo no histórico. Qualquer ação sobre o histórico exige avaliar o impacto nos clones.

**Sequência recomendada.** Inventariar e preservar o estado local incluindo os arquivos novos úteis. Separar código, ícones, motores e perfis de execução. Usar branch de integração com histórico de dev e main, sem sobrescrever a árvore local. Versionar um manifesto de motores com versões, origem, arquitetura, hash, licença e comando de obtenção. As três ferramentas soltas do FFmpeg passam de 210 milhões de bytes cada. O [GitHub limita arquivos no Git normal a 100 MiB](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github). Evitar a inclusão indiscriminada de `bin/win/lo/Data`, que contém áreas de perfil, atualização e cache. Reconstruir tudo em outro diretório e só então preparar um PR revisável.

## O custo do pacote

Medição por soma de bytes de arquivos, em unidades decimais. O instalador local tem **1.209.976.006 bytes** e seu SHA-512 confere com `dist/latest.yml`. A árvore descompactada tem **4.173.082.006 bytes** em 34.768 arquivos. Essa comparação vincula o instalador ao manifesto local. Ela não identifica o editor nem prova que a instalação reproduz a árvore medida. `Get-AuthenticodeSignature` devolveu `NotSigned` para o instalador e o executável descompactado.

| Local | Medição | O que fazer |
| --- | --- | --- |
| `resources/app/bin/win` | 1.600.763.600 bytes | Os 15.444 arquivos desta cópia têm o mesmo SHA-256 no caminho equivalente sob `resources/bin/win`. |
| `resources/bin/win` | 1.601.972.909 bytes | Manter um único local de distribuição. Rever antes os caminhos de GM e GS, que ainda leem a primeira cópia. |
| `resources/app/node_modules` | 568.555.342 bytes | Inclui 351,5 MB de ffprobe-static para Windows, Linux e macOS, além de ffmpeg-static e pdf-poppler. |
| `resources/app/samples` | 59.382.265 bytes | Excluir amostras, documentação de desenvolvimento e ferramentas de teste do pacote final. |
| `bin/win` na origem | LO 857,9 MB e FFmpeg 634,6 MB | Rever componentes necessários. Só `ffplay.exe` ocupa 212,6 MB e não encontrei uso no fluxo de conversão. |

Em `package.json:55-72`, o padrão amplo de arquivos se sobrepõe a `extraResources`. Retirar só a cópia redundante reduziria a árvore medida em **38,4%**, mantido o restante, para cerca de **2,57 GB**. A compressão do instalador precisa de nova medição. Somar economias que se sobrepõem daria uma estimativa enganosa.

**Risco na inicialização.** A fila importa o serviço de documentos logo na abertura. O módulo `infra/binaryPaths.js:31-47` exige LibreOffice, ImageMagick e FFmpeg imediatamente. A ausência de um único executável pode impedir até a conversão de fotos. Ao mesmo tempo, `core/videoConversionService.js:20-39` procura o FFmpeg pela variável de ambiente ou pelo PATH e ignora a cópia exigida. Detectar capacidades por operação e explicar o que falta, sem bloquear os outros modos.

**Falha provável ao enxugar o pacote.** `infra/binaryPaths.js:17-47` usa `NODE_ENV` e outros indicadores para decidir entre desenvolvimento e distribuição. Sem essa variável, pode escolher a cópia dentro de `app` mesmo empacotado. `core/pdfConversionService.js:19-49` monta caminhos a partir de `__dirname`. `main.js:15-24` pede o ícone em `resources/build`, ausente na árvore medida. Conferir o ícone na janela. Usar `app.isPackaged` no processo principal, injetar o diretório correto e testar cada motor antes de eliminar cópias. O pacote de Windows deveria carregar apenas binários destinados à arquitetura escolhida.

## Ambiente, dependências e privacidade

A versão observada foi Electron 39.2.4. O [calendário do Electron](https://releases.electronjs.org/schedule) registra fim de suporte da série 39 em 05/05/2026. Migrar para uma série suportada com testes de compatibilidade do preload, módulos nativos, diálogo e instalador. Aplicar a [orientação de assinatura do Electron](https://www.electronjs.org/docs/latest/tutorial/code-signing) ao ciclo de distribuição e verificar a identidade do editor em uma máquina limpa.

| Consulta local | Críticos | Altos | Moderados | Baixos | Total |
| --- | --- | --- | --- | --- | --- |
| `npm audit` | 2 | 35 | 5 | 1 | 43 |
| `npm audit --omit=dev` | 1 | 4 | 1 | 0 | 6 |

Os totais descrevem pacotes sinalizados pelo registro npm no momento da consulta. A segunda linha é um subconjunto da primeira. Não se mediu explorabilidade. O segundo comando também exclui o Electron, que é distribuído junto com o produto.

- A árvore de produção sinalizou `cross-spawn`, `sharp`, `mammoth`, `@xmldom/xmldom`, `underscore` e `semver`. Conferi a presença dos cinco primeiros sob os caminhos indicados na árvore descompactada. O caminho aninhado do semver diverge no pacote. Verificar o inventário final separadamente. Priorizar a cadeia de processamento ativa, atualizar em lotes e repetir os testes de fidelidade.
- A fila usa `gm` diretamente em `core/pdfConversionService.js:13`. Ele chega como dependência indireta de `pdf2pic`, e o lockfile registra o encerramento da manutenção em `package-lock.json:4399`. Remover `pdf2pic` isoladamente pode impedir o início da aplicação. Fixar dependências usadas diretamente e avaliar uma única implementação de PDF.
- Não encontrei importação direta de Mammoth, pdf-lib ou PDFKit no percurso da aplicação. `infra/pdfConverter.js` carrega pdf-poppler, enquanto a fila usa outro serviço. Verificar cobertura antes de separar ferramentas de teste e retirar motores inativos. O ensaio de fidelidade de DOCX usou Mammoth como leitor auxiliar.
- `index.html:6-10` pede JavaScript do Tailwind e fonte externa. A [documentação do Tailwind](https://tailwindcss.com/docs/installation/play-cdn) reserva a CDN ao desenvolvimento. O renderer tem acesso às funções expostas pelo preload. Empacotar estilos e fontes, externalizar scripts e manipuladores embutidos e aplicar uma política de conteúdo restrita. Seguir a [lista de segurança do Electron](https://www.electronjs.org/docs/latest/tutorial/security) para validar emissor de IPC, limitar navegação e novas janelas, revisar permissões e construir texto com `textContent`.
- `main.js:163-204` verifica a presença do tipo e da lista. Centralizar validação de operação, extensão, limites de dimensão e número de arquivos, opções permitidas e destino. Aceitar apenas nomes de saída válidos para o diretório escolhido. A ponte já expõe comandos específicos, um bom ponto de partida.
- `infra/logger.js:6-29` grava em Downloads. `core/queueManager.js:35-42,340-366` e `core/docConversionService.js:86-103` registram caminhos e diagnósticos extensos. Reduzir dados por padrão, limitar tamanho e retenção, oferecer exportação revisável de diagnóstico e impedir que uma falha de log bloqueie o app.
- Houve registros de tentativa de verificar atualizações do LibreOffice no perfil de ensaio. Não se observou envio do conteúdo dos documentos. Antes de prometer ausência total de comunicação, testar a distribuição com rede bloqueada e monitorar chamadas do aplicativo e dos motores. Remover dados de perfil do pacote.
- A licença ISC declarada no npm cobre a declaração do projeto. Fazer inventário separado de cada componente distribuído, com avisos, fontes e termos aplicáveis. O FFmpeg local 8.0.1 informa `--enable-gpl --enable-version3`. Consultar as [orientações do FFmpeg](https://ffmpeg.org/legal.html) e os [termos da Artifex para Ghostscript](https://artifex.com/licensing) antes de decidir a distribuição. O inventário técnico não resolve a compatibilidade jurídica de uma distribuição específica.

## Testes e desempenho

Ambiente Windows com Node 24.18.0 e npm 11.16.0. A consulta de dependências usou os manifestos locais. `npm ci --dry-run --ignore-scripts` simulou a reconciliação com uma dependência extra. Ainda falta executar instalação integral e build em uma máquina limpa.

| Ensaio | Resultado | Interpretação |
| --- | --- | --- |
| `npm test` | Código 1 com “no test specified” | O comando padrão não cobre a aplicação. |
| `samples/test-mvp-conversions.js` em cópia isolada | Cinco sucessos, MP3 com `ENOENT` e processo com código 0 | Foram usados um vídeo azul de 1 s com som e duas imagens sintéticas, perfil isolado e PATH mínimo. Um teste que depende só do código de saída aprovaria esse erro. |
| Exemplo de DOCX do relatório de integridade | Código 1 na asserção de proteção. `completed`, vizinho ausente e saída idêntica ao controle | Reprodução independente executada a partir do exemplo publicado nesta auditoria. |
| Fila real de 30 PNGs em três rodadas | 1.449, 1.510 e 1.527 ms. **90 de 90** arquivos reconhecidos como WebP 640 × 480 | Mesma imagem gerada de 1024 × 768 sob nomes únicos, largura 640 e qualidade 80. Mediana de 1,51 s por lote, sem UI. |
| Memória do Node amostrada na conclusão dos itens | Máximos observados de 81, 82 e 92 MiB de RSS | Mesmo processo nas três rodadas. O método não captura todos os picos nem demonstra vazamento. |
| Fila simulada de 1.000 itens | 501.500 consultas a status e mil objetos retidos | Considerar cursor de pendentes e histórico limitado. Medir a renderização separadamente. |

O gargalo de lotes pode aparecer na tela antes dos motores. `index.html:881-939,960-972` refaz a lista por evento e procura tarefas linearmente. `core/imageVectorService.js:46` executa ImageMagick de forma síncrona no processo principal. O serviço de vídeo acumula o diagnóstico completo em memória. Preferir processo assíncrono com tempo limite, cancelamento, logs limitados e progresso agregado. Medir latência de interação, memória e disco temporário com 1, 30 e 1.000 itens antes de aumentar concorrência.

## Interface sem rede

Foi usada uma janela Electron 39.2.4 oculta e isolada, sem preload e sem acesso HTTP/HTTPS. A cópia de teste embutiu o próprio logotipo e um medidor de geometria. O tamanho externo inicial de `main.js:28-31` foi 1080 × 720. A área interna medida foi 1064 × 681. A segunda e a terceira medições simulam o CSS local com importação completa de Tailwind 4.1.17 e fonte do sistema. A aparência da CDN em produção continua sem medição.

| Cenário | Altura da página | Posição vertical de Converter |
| --- | --- | --- |
| HTML atual, rede bloqueada | 3.292 px | 2.016 a 2.181 px |
| CSS completo simulado, área de 1064 × 681 | 928 px | 773 a 823 px |
| CSS completo simulado, área mínima de 1008 × 661 | 1.540 px, uma coluna | 773 a 823 px |

O botão ficou abaixo da área inicial em todos esses cenários. Reduzir a altura do cabeçalho, colocar a seleção de arquivos em primeiro plano, reservar espaço para a ação principal e reavaliar a mudança de colunas considerando a área interna da janela. Confirmar com o instalador em escalas de 100%, 125% e 150%. A remoção de `File.path` consta das [mudanças do Electron 32](https://www.electronjs.org/docs/latest/breaking-changes). Associar o evento já produzido pelo preload ao fluxo de seleção e verificar o arraste real a partir do Explorer.
