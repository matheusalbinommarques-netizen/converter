# Backlog priorizado do Universal Converter

**P3 com 13 de 14 itens concluídos.** A beta 4 tem 26 operações. A UC-40 tem implementação e testes locais, com a instalação entre versões assinadas pendente de UC-15 e UC-16. Veja o [guia visual](design/README.md), as [medições](desempenho-p3.md) e a [validação](validacao-windows.md).

**P2 com 15 de 15 itens concluídos.** A beta 3 inclui 19 operações e 22 perfis padrão. A [validação local](validacao-windows.md) cobre o menu em registro isolado e a entrega da seleção ao Electron. A rodada manual do Windows limpo continua em UC-16.

**P1 com 11 de 13 itens concluídos.** UC-04 a UC-14 passaram nos testes locais ou no [GitHub Actions](validacao-windows.md#github-actions-no-windows). As etapas restantes de distribuição estão registradas em UC-15 e UC-16.

**P0 com UC-01 e UC-02 concluídos.** A preparação do pacote completo está automatizada. O último critério de UC-03 é a validação em uma instalação limpa do Windows x64.

| Ordem | Prioridade | Resultado esperado |
| --- | --- | --- |
| 01–03 | [P0 · Corrigir primeiro](#p0) | Preservar o conteúdo esperado e conseguir reconstruir o aplicativo |
| 04–16 | [P1 · Próximas entregas](#p1) | Dar controle sobre tarefas longas, facilitar o uso recorrente e preparar a versão estável |
| 17–31 | [P2 · Produtividade](#p2) | Reduzir ajustes repetitivos e permitir conferir o resultado antes de exportar |
| 32–45 | [P3 · Expansão](#p3) | Atender fluxos especializados, reduzir o pacote e automatizar tarefas |

## Divulgação da beta 4 no GitHub

- [x] Configurar a descrição, o link de versões e os tópicos do repositório.
- [x] Preparar a [capa de compartilhamento](design/universal-converter.png) com uma captura da conversão em lote.
- [x] Destacar no [README](../README.md) o download, o aviso de beta sem assinatura, a conferência do SHA-256, os primeiros passos e o status do Windows.
- [x] Criar os formulários de [erro](../.github/ISSUE_TEMPLATE/erro.yml) e [sugestão](../.github/ISSUE_TEMPLATE/sugestao.yml) e o [guia de contribuição](../CONTRIBUTING.md).
- [x] Ativar a [capa personalizada](https://repository-images.githubusercontent.com/1108010520/a602447b-a4a3-43a3-b026-114271ec9f5e) na prévia dos links do GitHub e verificar o acesso público à imagem.
- [x] Integrar a `dev` à `main` pelo [PR #3](https://github.com/matheusalbinommarques-netizen/converter/pull/3). Conferir na página pública o README, o link da beta 4 e os campos dos dois [formulários de feedback](https://github.com/matheusalbinommarques-netizen/converter/issues/new/choose).
- [x] Validar os 73 testes e a interface do Electron no [push da dev](https://github.com/matheusalbinommarques-netizen/converter/actions/runs/52644195150) e no [pull request](https://github.com/matheusalbinommarques-netizen/converter/actions/runs/52644223439).
- [x] Validar a [main após o merge](https://github.com/matheusalbinommarques-netizen/converter/actions/runs/52644586794). Passaram os 73 testes, a interface, a preparação offline, a segunda abertura e as 26 operações nas edições pública e Full.

## Como usar

A ordem de leitura é a ordem sugerida de execução. Os códigos UC são estáveis e podem ser mantidos se a prioridade mudar. Marque a caixa quando o critério de aceite estiver atendido e verificado.

- **Impacto** considera gravidade, frequência provável, número de pessoas beneficiadas e bloqueios para outras entregas. As classificações são estimativas de produto, sem telemetria de uso.
- **Esforço P** indica uma mudança localizada. **M** envolve mais de um componente. **G** envolve um fluxo completo, integração externa ou mudança de arquitetura. As letras indicam tamanho relativo, sem compromisso de prazo.
- **Depende de** identifica o trabalho necessário para completar o item. Itens sem dependência indicada podem avançar em paralelo.

O ponto de partida é a beta para Windows com 17 operações e 20 perfis. Já existem comparação de imagens, memória do último ajuste, pausa entre tarefas, cancelamento de pendentes, repetição individual e proteção contra sobrescrita. Essas capacidades devem continuar funcionando.

<a id="p0"></a>
## P0 · Corrigir primeiro

- [x] **UC-01 · Escolher a cor de fundo ao converter transparência para JPG** — Impacto alto · Esforço P
  - **Verificado** — Testes de pixels em JPG, PNG e WebP e comparação da prévia com o JPG salvo no Electron.
  - O JPG usa branco por padrão e permite escolher outra cor para as regiões transparentes.
  - **Aceite** — O desenho preto permanece visível no fundo branco. A cor escolhida aparece tanto em Comparar quanto no JPG exportado. PNG e WebP preservam o canal alfa.
  - [Conversor de imagens](../infra/imageConverter.js) · [Catálogo](../ui/catalog.js)

- [x] **UC-02 · Conferir a grade de spritesheets sem JSON válido** — Impacto alto · Esforço M
  - **Verificado** — FFprobe confirmou 16 quadros de 64 × 64 a 12 fps e a leitura dos pixels confirmou a ordem. O teste do Electron confere o bloqueio da grade incompatível, a edição e a leitura do JSON.
  - A prévia mostra o recorte sobre a imagem. Sem metadados válidos, é preciso informar o tamanho de cada quadro ou o número de colunas e linhas.
  - **Aceite** — Uma grade 4 × 4 sem JSON gera 16 quadros de 64 × 64, na ordem correta, a 12 fps. Uma grade incompatível exibe o motivo antes da conversão. Com JSON válido, os valores originais aparecem preenchidos.
  - [Reconstrução do vídeo](../core/spritesheetToVideoService.js) · [Campos disponíveis](../ui/catalog.js)

- [ ] **UC-03 · Reproduzir o pacote completo em um clone limpo** — Impacto muito alto · Esforço G
  - [x] Fixar versões, origens e hashes dos motores no [manifesto](../scripts/engines.json).
  - [x] Automatizar o [preparo dos motores](../scripts/prepare-runtime.cjs) e documentar o [procedimento do clone ao instalador](../README.md#ambiente-de-desenvolvimento).
  - [x] Conferir o instalador e a interface empacotada. Testar as [17 operações](../tests/bundle-operations.cjs) com perfil temporário e PATH restrito ao System32.
  - **Resultado local** — Clone separado com os fontes desta revisão, instalação via `npm ci`, 34 arquivos conferidos no ASAR, 17 de 17 operações aprovadas. O instalador de teste tem 300.158.202 bytes e SHA-256 `d8a0a25fd5881aba7280a399593bd39a6a84ac2644bb8c8ec08341da6c9bc859`.
  - [x] Gerar e verificar a beta 4 a partir de um checkout limpo no [Windows do GitHub Actions](validacao-windows.md#github-actions-no-windows), com os motores obtidos pelo preparo automático.
  - [ ] Repetir o procedimento em Windows x64 recém-instalado, com a rede desligada durante os testes de conversão.
  - **Aceite** — Em Windows x64 limpo, o procedimento documentado gera o instalador sem copiar pastas pessoais. A verificação do pacote passa e as 17 operações funcionam com amostras locais, sem motores globais ou rede durante as conversões.

<a id="p1"></a>
## P1 · Próximas entregas

### Controle da fila

- [x] **UC-04 · Centralizar o controle de processos externos** — Impacto muito alto · Esforço M
  - **Aceite** — FFmpeg, FFprobe, Ghostscript e LibreOffice compartilham uma interface para iniciar, acompanhar, interromper e relatar erros. Uma falha ou processo travado tem tratamento testável e libera os recursos da tarefa.
  - [Fila](../core/queueManager.js) · [Vídeo](../core/videoConversionService.js) · [Documentos](../core/docConversionService.js)

- [x] **UC-05 · Cancelar a conversão em andamento** — Impacto muito alto · Esforço G · Depende de UC-04
  - **Aceite** — Cancelar um vídeo longo interrompe o motor, remove os temporários e deixa a saída anterior intacta. A tarefa termina uma única vez como cancelada e a próxima respeita a pausa da fila. Motores sem interrupção imediata informam quando vão parar.

- [x] **UC-06 · Exibir progresso real e estimativa de tempo** — Impacto muito alto · Esforço M · Depende de UC-04
  - **Aceite** — Um vídeo com duração conhecida mostra progresso por tempo processado. Um lote mostra quantos itens terminaram e o total. Quando faltarem dados, a tela indica a etapa atual e omite estimativas incertas. A conclusão só aparece após salvar as saídas.

- [x] **UC-07 · Resumir o lote e repetir todas as falhas** — Impacto alto · Esforço M
  - **Aceite** — Dois lotes na mesma sessão têm resumos separados com contagens, tempo, bytes de entrada e saída, economia ou aumento e acesso à pasta. Num lote de 50 com duas falhas, “Repetir falhas” reenvia somente essas duas.

### Uso recorrente e arquitetura

- [x] **UC-08 · Unificar a configuração do usuário** — Impacto alto · Esforço P
  - **Aceite** — Um único serviço lê, migra e grava configurações. Perfis antigos continuam válidos e um arquivo inválido ou sem permissão de escrita não impede a conversão. Testes e amostras usam perfis descartáveis.
  - [Configuração única](../core/configService.js) · [Perfis descartáveis](../samples/profile.js)

- [x] **UC-09 · Salvar perfis personalizados e fixar favoritos** — Impacto muito alto · Esforço M · Depende de UC-08
  - **Aceite** — É possível criar, editar, renomear, excluir e fixar “Fotos para meu site” com WebP, 1.920 px e qualidade 85%. Ao reiniciar, o atalho reaplica os valores sem memorizar os arquivos de entrada. Os perfis padrão permanecem disponíveis.

- [x] **UC-10 · Separar a interface por responsabilidade** — Impacto alto · Esforço M
  - **Aceite** — Extrair estado, seleção de arquivos, formulário, prévias, diálogos e atividade do [renderer](../ui/renderer.js) em mudanças pequenas. Os testes de interface continuam passando nos três tamanhos de janela, com os dois temas e os atalhos existentes.

- [x] **UC-11 · Modularizar o cadastro de operações** — Impacto alto · Esforço G
  - **Aceite** — Cada operação declara entradas, opções, agrupamento, saídas e motor em um lugar identificável. Seletor, validação no processo principal e fila usam as mesmas regras. Um teste detecta operações sem executor ou com campos divergentes. Preservar o carregamento sob demanda.
  - [Catálogo compartilhado](../ui/catalog.js) · [Tipos de tarefa](../core/taskTypes.js) · [Fila](../core/queueManager.js)

### Distribuição estável

- [x] **UC-12 · Automatizar testes no Windows com GitHub Actions** — Impacto muito alto · Esforço M · Depende de UC-03
  - [x] [Fluxo de Windows](../.github/workflows/windows.yml) criado para PRs, pushes, tags de versão e execução manual. Em uma cópia de teste, uma falha proposital fez `npm test` devolver código 1.
  - [x] Executar localmente `npm ci`, testes Node e Electron, compilação e `npm run verify:dist`. [Resultados da beta 2 e SHA-256](validacao-windows.md#registro-local-da-beta-2).
  - [x] Confirmar a [falha controlada no GitHub Actions](https://github.com/matheusalbinommarques-netizen/converter/actions/runs/52625618874) no [PR de teste #2](https://github.com/matheusalbinommarques-netizen/converter/pull/2). Os 68 testes do aplicativo passaram e somente o teste proposital falhou.
  - [x] Confirmar a [execução bem-sucedida após a correção](https://github.com/matheusalbinommarques-netizen/converter/actions/runs/52625825425) no mesmo PR. Passaram os 68 testes do aplicativo, o controle e a interface no Electron.
  - [x] Conferir o [push na dev](https://github.com/matheusalbinommarques-netizen/converter/actions/runs/52626245537) e a [execução completa](https://github.com/matheusalbinommarques-netizen/converter/actions/runs/52626244344). Os 68 testes, a interface, a montagem do instalador e as 26 operações do pacote passaram no Windows.
  - **Aceite** — Cada proposta de alteração executa os testes de Node e Electron. Uma falha proposital torna a execução vermelha. A preparação de versão também confere os recursos empacotados, os motores e o instalador.

- [x] **UC-13 · Remover componentes sem uso e atualizar dependências** — Impacto alto · Esforço M
  - **Resultado local** — Removidos os componentes legados de CSS, GraphicsMagick, PDF e configuração duplicada. As amostras usam perfis temporários. Sharp 0.35.6, Electron 45.8.2 e electron-builder 26.18.0 testados com 42 testes Node, interface e 17 operações do pacote.
  - **Aceite** — Conferir os usos de Tailwind, PostCSS, GraphicsMagick, do conversor PDF antigo e das amostras. Remover somente o que estiver obsoleto. Atualizar Electron e bibliotecas por grupos, validando as conversões e o pacote após cada grupo.

- [x] **UC-14 · Revisar a distribuição dos componentes de terceiros** — Impacto alto · Esforço M · Depende de UC-03
  - [x] Definir o Universal Converter como gratuito e de código aberto. Manter a licença ISC declarada no projeto e incluir o [texto da licença](../LICENSE) no repositório e no pacote verificado pelo GitHub Actions.
  - [x] Gerar inventário, incluir avisos dos dez módulos da distribuição, licenças e [revisão dos componentes](distribuicao.md).
  - [x] [Comparar os binários do Ghostscript](validacao-windows.md#registro-local-da-beta-2) com os do instalador assinado da Artifex. Os dois hashes conferem.
  - [x] Escolher a edição comunitária AGPL do Ghostscript como programa externo e identificar o arquivo de código-fonte da Artifex por SHA-256. Retirar os quatro binários da árvore de código e automatizar a extração do instalador oficial verificado.
  - [x] Identificar Inter 4.001 e a receita do libvips, revisar as 135 fontes da pasta Fonts, o [OpenSymbol](validacao-windows.md#revisão-de-terceiros-da-beta-4) e dez DLLs de runtime do MSI do Office. Registrar origens, licenças e restrições na [revisão de distribuição](distribuicao.md).
  - [x] Validar o instalador público sem motores externos, o preparo pelo usuário e as 26 operações offline.
  - [x] Incluir os fontes da DLL de mídia do Chromium e os ajustes do Electron. Os nove patches se aplicaram sem conflitos.
  - [x] [Identificar os motores da beta 1](validacao-windows.md#verificação-histórica-da-beta-1) e conferir o SHA-256 do instalador com o registro público.
  - [x] Mover a release da beta 1 para rascunho. A tag e os dois ativos foram preservados. Os downloads anônimos do instalador e da soma de verificação passaram a retornar HTTP 404.
  - [x] Conferir as cinco DLLs do Electron e os hashes do inventário da instalação preparada.
  - [x] Repetir o preparo e o teste da interface após a inclusão dos fontes. A segunda abertura reutilizou os componentes preparados.
  - [x] As 26 operações passaram na verificação final do [instalador público da beta 4](validacao-windows.md#revisão-de-terceiros-da-beta-4).
  - **Aceite** — O inventário do pacote final identifica versões, origens, licenças e avisos dos binários, bibliotecas, fontes e ícones. Registrar a revisão das condições de redistribuição e resolver as pendências antes da publicação estável.

- [ ] **UC-15 · Assinar o aplicativo e o instalador** — Impacto alto · Esforço M
  - [x] Preparar `npm run dist:signed` e [verificação de versão, assinatura e editor](../scripts/check-signature.ps1). O verificador rejeitou a beta sem assinatura com código 1.
  - [x] Conferir a versão 1.0.0-beta.2 na interface do pacote e nos dois executáveis. O Windows indicou `NotSigned` para ambos.
  - [x] Comparar as opções gratuitas de assinatura. A SignPath Foundation atende ao formato EXE mediante aprovação. A assinatura da Microsoft Store se aplica ao MSIX. Certificados autoassinados ficam restritos a testes.
  - [x] Conferir o ambiente. Nenhum certificado de assinatura de código foi encontrado nos repositórios pessoais do Windows nem havia integração SignPath configurada no projeto.
  - [x] Documentar a [política de assinatura, privacidade e candidatura](assinatura.md), criar os dois modelos de configuração de artefato e validar os workflows com actionlint.
  - [x] Preparar o [fluxo manual da SignPath](../.github/workflows/assinatura.yml) em duas etapas. Conferir o aplicativo antes de gerar o instalador, comparar a cópia interna e recalcular os hashes depois de assinar o NSIS.
  - [x] Executar `npm run test:signing` sem instalar uma raiz de confiança. Os dois executáveis da beta 4 receberam o mesmo certificado temporário e carimbos RFC 3161. O verificador de produção rejeitou a cadeia não confiável. [Registro do ensaio](validacao-windows.md#ensaio-de-assinatura-da-beta-4).
  - [x] Conferir o manifesto, o preparo offline, a segunda abertura e a interface com a versão `1.0.0-beta.4` do pacote de teste.
  - [x] Conferir as 26 operações do instalador de teste assinado com `npm run verify:public -- --test-signing`. Todas passaram.
  - [x] Organizar as alterações das UC-14 e UC-15 em commits e preparar o workflow para guardar apenas o instalador público sem assinatura e o SHA-256.
  - [x] Enviar os cinco commits para a dev. O [push da revisão 9587ba0](https://github.com/matheusalbinommarques-netizen/converter/actions/runs/52636450165) passou nos 73 testes e na interface do Electron.
  - [x] Montar a edição pública e validar o preparo offline, a interface e as 26 operações no [Windows do GitHub Actions](https://github.com/matheusalbinommarques-netizen/converter/actions/runs/52636510563).
  - [x] Validar as 26 operações da Full de teste e conferir o instalador da edição pública. O aplicativo e o instalador indicaram `NotSigned` e versão `1.0.0-beta.4`. O SHA-256 do artefato do Actions conferiu com o arquivo baixado.
  - [x] Publicar a [beta 4 experimental sem assinatura](https://github.com/matheusalbinommarques-netizen/converter/releases/tag/v1.0.0-beta.4) como pré-lançamento. Conferir os dois downloads públicos sem autenticação, a tag, o código e as licenças. A beta 1 permanece em rascunho. [Registro e SHA-256](validacao-windows.md#publicação-experimental-da-beta-4).
  - [ ] Reunir referências externas sobre o uso do projeto para a candidatura.
  - [ ] Obter a aprovação da SignPath Foundation e configurar as credenciais, ou disponibilizar outro certificado público confiável.
  - [ ] Gerar os dois executáveis com a credencial real do editor e conferir o resultado no Windows.
  - **Aceite** — Com credencial de assinatura disponível, o Windows verifica o editor nos dois executáveis e a versão exibida no aplicativo corresponde à versão distribuída. O pacote de teste continua identificável como beta.

- [ ] **UC-16 · Validar a candidata estável em Windows limpo** — Impacto muito alto · Esforço M · Depende de UC-12, UC-13, UC-14 e UC-15
  - [x] Testar localmente os atalhos, caminhos com acentos, falhas simuladas de gravação, recuperação e 17 operações com motores do pacote. Os testes aceitam uma pasta instalada com `--installed`.
  - [ ] Executar o [roteiro completo](validacao-windows.md) em Windows limpo, incluindo instalação, uso desconectado, Narrador, falhas reais, atualização e desinstalação.
  - **Aceite** — Com usuário comum, instalar, converter offline, atualizar e desinstalar sem perder resultados. Registrar também arraste pelo Explorer, teclado e Narrador, caminhos com acentos, disco cheio, destino sem permissão e recuperação de falhas.

<a id="p2"></a>
## P2 · Produtividade

### Preparar e revisar lotes

- [x] **UC-17 · Renomear saídas em lote com prévia** — Impacto alto · Esforço M
  - **Aceite** — Prefixo, sufixo, nome original e sequência geram uma lista de nomes previstos. A prévia sinaliza colisões. O salvamento verifica novamente o destino, preserva arquivos existentes e mantém PNG e JSON com o mesmo sufixo.

- [x] **UC-18 · Adicionar pastas inteiras** — Impacto alto · Esforço M
  - **Aceite** — O seletor e o arraste aceitam pastas, permitem incluir subpastas e mostram quantos itens foram aceitos, repetidos ou ignorados. É possível cancelar a leitura de uma pasta grande antes de enfileirar.

- [x] **UC-19 · Organizar os ajustes em Básico, Avançado e Destino** — Impacto alto · Esforço M · Depende de UC-10
  - **Aceite** — Formato, qualidade e dimensões continuam fáceis de localizar. Codec, bitrate, compressão e metadados aparecem quando aplicáveis. Pasta, nome e política de conflito ficam juntos. O botão principal permanece acessível em 820 × 600.

- [x] **UC-20 · Tornar a prévia central sensível à operação** — Impacto alto · Esforço M · Depende de UC-10
  - **Aceite** — Com uma imagem, a área central apresenta o resultado selecionado. Com várias entradas, exibe lista com tamanho, destino e saída prevista. A seleção e a ordem sobrevivem à troca de visualização. Manter a identidade visual e os dois temas.

- [x] **UC-21 · Ajustar a imagem durante a comparação** — Impacto alto · Esforço M · Depende de UC-20
  - **Aceite** — Alterar largura ou qualidade atualiza a comparação e o tamanho depois de uma breve pausa. Uma resposta antiga nunca substitui a mais recente. O arquivo final corresponde aos parâmetros da última prévia válida.

- [x] **UC-22 · Comprimir imagens até um tamanho definido** — Impacto muito alto · Esforço M
  - **Aceite** — O perfil “Otimizar para web” permite definir uma meta como 500 KB e limites de qualidade e resolução. A tela informa o tamanho medido e avisa quando a meta for inviável sem exceder esses limites.

- [x] **UC-23 · Comprimir vídeo até um tamanho definido** — Impacto alto · Esforço G · Depende de UC-04 e UC-06
  - **Aceite** — Para uma meta de 25 MB, o cálculo considera duração e áudio. Conferir o tamanho final, preservar sincronização e avisar se a meta exigir redução adicional de qualidade ou resolução.

- [x] **UC-24 · Remover metadados de forma explícita** — Impacto médio · Esforço P
  - **Aceite** — A interface informa quais dados são removidos ou mantidos por formato. Um teste com JPEG contendo GPS e orientação confirma que a saída sem metadados mantém a orientação visual e não contém as coordenadas.

- [x] **UC-25 · Integrar conversões ao menu do Explorer** — Impacto muito alto · Esforço G · Depende de UC-09
  - [x] Conferir cadastro e remoção com o importador do Windows em uma chave temporária isolada. Conferir filtros por extensão, favoritos e seleção de vários caminhos.
  - [x] Abrir a revisão no Electron com uma seleção múltipla, sem converter automaticamente. Executar a [macro do desinstalador](../tests/explorer-cleanup.cjs) em chave isolada e confirmar a remoção das 20 entradas.
  - **Aceite** — O menu oferece ações compatíveis e perfis favoritos para um ou vários arquivos. A ação abre a revisão com a seleção pronta. É possível desativar a integração e a desinstalação remove as entradas.

### Desempenho e continuidade

- [x] **UC-26 · Isolar operações pesadas do processo principal** — Impacto alto · Esforço G · Depende de UC-04
  - [Medições antes e depois](desempenho-p2.md) · [Teste de queda do processo](../tests/productivity.test.js)
  - **Aceite** — Medir resposta e memória antes e depois. Durante um PDF grande ou uma composição de imagens, a janela continua navegável. Uma falha no processo de trabalho é reportada e a próxima tarefa pode prosseguir.

- [x] **UC-27 · Processar imagens em paralelo com limite configurável** — Impacto alto · Esforço M · Depende de UC-26
  - [Comparação de 1, 2 e 4 processos](desempenho-p2.md) · Configurável em Preferências.
  - **Aceite** — Comparar a execução sequencial com diferentes limites em um lote de 1.000 imagens. Registrar tempo, memória e resposta da interface. Verificar pausa, cancelamento, homônimos e ordem de operações agrupadas. Manter opção sequencial.

- [x] **UC-28 · Recuperar a fila após interrupção inesperada** — Impacto alto · Esforço G · Depende de UC-05 e UC-08
  - **Resultado local** — Testado com dados de recuperação de uma sessão interrompida. O Electron retomou a pendente, abriu a interrompida para revisão e ignorou a concluída. O arquivo local foi removido ao esvaziar a recuperação.
  - **Aceite** — Após uma interrupção, oferecer retomada das pendentes e revisão das interrompidas, sem repetir saídas concluídas. Permitir descartar os dados de recuperação. O encerramento normal continua respeitando a privacidade do histórico da sessão.

### Documentos e manutenção

- [x] **UC-29 · Unir, dividir e reordenar páginas de PDF** — Impacto alto · Esforço G · Depende de UC-20
  - **Aceite** — Miniaturas permitem combinar dois PDFs, reordenar páginas com mouse ou teclado e exportar um intervalo. Conferir ordem, quantidade, dimensões e preservação dos originais.

- [x] **UC-30 · Reduzir PDF para envio por e-mail** — Impacto alto · Esforço G
  - **Aceite** — Exibir tamanho antes e depois, permitir uma meta e avisar sobre perda de qualidade ou meta inviável. Validar PDFs digitais e digitalizados, preservando páginas e texto pesquisável quando presente.

- [x] **UC-31 · Adotar TypeScript gradualmente nos contratos** — Impacto médio · Esforço M · Depende de UC-11
  - [Contratos](../contracts/converter.ts) · [Casos negativos](../contracts/negative.ts). A verificação integrada a `npm test` rejeitou cinco alterações incompatíveis.
  - **Aceite** — Tipar operações, tarefas, eventos e a ponte IPC. A verificação automática rejeita campos incompatíveis em uma alteração de teste. O restante do JavaScript segue funcionando durante a migração.

<a id="p3"></a>
## P3 · Expansão

### Edição e ferramentas para criadores

- [x] **UC-32 · Reproduzir a animação da spritesheet antes de exportar** — Impacto alto para criadores · Esforço M · Depende de UC-02 e UC-20
  - **Resultado local** — A [prévia no Electron](design/previa-grade.png) avançou até 15 de 15, voltou ao início e respeitou a velocidade configurada.
  - **Aceite** — A prévia permite reproduzir, pausar, avançar um quadro e ajustar FPS. A ordem, a velocidade e o último quadro coincidem com a exportação, inclusive em grades incompletas.

- [x] **UC-33 · Recortar vídeo com prévia** — Impacto alto · Esforço M · Depende de UC-04 e UC-20
  - **Resultado local** — [Prévia no Electron](design/corte-video.png) e [teste do trecho salvo](../tests/clips.test.js) com vídeo e áudio dentro de 60 ms e verificação do quadro inicial do GIF.
  - **Aceite** — O player permite marcar início e fim e reproduzir o trecho. Vídeo e GIF respeitam o intervalo. O vídeo mantém o áudio sincronizado quando habilitado.

- [x] **UC-34 · Recortar áudio pela forma de onda** — Impacto médio · Esforço M · Depende de UC-04 e UC-20
  - **Resultado local** — [Teste de corte](../tests/clips.test.js) entre 1,25 e 2,45 s. Tolerância de duração de 10 ms em WAV e FLAC, 120 ms em MP3, OGG e M4A, 150 ms em AAC.
  - **Aceite** — É possível ouvir a seleção, ajustar os limites e exportar apenas o trecho. A duração final é verificada com tolerância documentada por formato.

- [x] **UC-35 · Converter GIF em spritesheet e exportar quadros** — Impacto médio · Esforço M
  - **Resultado local** — Os [testes de criação](../tests/creator.test.js) cobrem transparência e duração do GIF, pixels e deslocamentos, atlas, dimensões dos ícones e contornos internos no SVG.
  - **Aceite** — Um GIF com transparência e intervalos variáveis gera PNG e JSON com ordem e duração dos quadros. Também é possível exportar os quadros como imagens numeradas.

- [x] **UC-36 · Preparar pixel art e remover margens transparentes** — Impacto médio · Esforço M
  - **Aceite** — Ampliar uma imagem em escala inteira sem introduzir cores intermediárias. O recorte opcional remove apenas bordas transparentes e registra o deslocamento necessário para manter o alinhamento da animação.

- [x] **UC-37 · Gerar atlas de texturas para jogos** — Impacto médio · Esforço G · Depende de UC-36
  - **Resultado local** — [Piloto automatizado](../tests/creator.test.js) com o importador JSON e as classes de textura e quadro do Phaser 3.90.0, usando pixels do PNG gerado.
  - **Aceite** — Empacotar imagens de tamanhos diferentes, configurar espaçamento e exportar coordenadas e deslocamentos. Validar a importação do atlas em pelo menos uma engine de jogos escolhida para o piloto.

- [x] **UC-38 · Gerar ICO e favicons em várias resoluções** — Impacto médio · Esforço M
  - **Aceite** — Uma imagem gera um ICO com vários tamanhos e um conjunto de favicons PNG. Conferir as dimensões, a transparência e os nomes dos arquivos.

- [x] **UC-39 · Oferecer vetorização real de imagens** — Impacto médio · Esforço G
  - **Aceite** — Diferenciar a ação atual de incorporar bitmap da nova opção de traçar contornos. Um logotipo simples gera um SVG com caminhos editáveis e prévia do nível de detalhe.

### Distribuição, aceleração e automação

- [ ] **UC-40 · Oferecer atualização automática verificável** — Impacto alto · Esforço G · Depende de UC-15 e UC-16
  - [x] Consultar a versão estável sob demanda ou automaticamente por opção do usuário. Permitir adiar por 24 horas e exigir confirmação antes da instalação.
  - [x] [Simular interrupção, falta de rede, divergência de hash e de editor e fila ativa](../tests/updates.test.js). Conferir no Electron a persistência da configuração e do fluxo salvo ao recarregar a janela.
  - [ ] Instalar uma versão estável sobre uma versão anterior com assinatura do editor e confirmar preferências e abertura offline no [Windows limpo](validacao-windows.md#atualização-entre-versões-assinadas).
  - **Aceite** — A atualização identifica a versão correta, valida o pacote, respeita a fila ativa e pode ser adiada. Testar atualização interrompida, preservação das preferências e abertura sem internet.

- [x] **UC-41 · Avaliar edições Lite e Full ou motores opcionais** — Impacto médio · Esforço G · Depende de UC-03 e UC-14
  - **Aceite** — Comparar tamanho, instalação, primeira conversão e manutenção das alternativas. Escolher uma estratégia com base nas medições. Preservar uma versão completa offline e explicar como habilitar operações ausentes na versão reduzida.
  - **Decisão** — Manter a Full offline para testes locais. A [UC-14](distribuicao.md) separou o instalador público com preparação inicial das 26 operações. Na [comparação em base comum](desempenho-p3.md), a Lite reduziu o pacote em 43% e a extração de 28,04 s para 2,57 s, com perda das operações do LibreOffice.

- [x] **UC-42 · Avaliar aceleração de vídeo por GPU** — Impacto alto para vídeos longos · Esforço G · Depende de UC-04
  - **Resultado local** — [Teste de 900 quadros](../tests/gpu-benchmark.cjs) em 720p. CPU com libx264 em 3,94 s, 11.391.903 bytes e PSNR de 44,52 dB. Radeon RX 580 com AMF em 4,34 s, 19.311.781 bytes e 49,45 dB. GPU opcional e retorno ao software.
  - **Aceite** — Comparar tempo, tamanho e qualidade com CPU em hardware compatível. Voltar ao modo por software se a aceleração falhar.

- [x] **UC-43 · Reconhecer texto de documentos digitalizados com OCR offline** — Impacto alto para documentos · Esforço G
  - **Resultado local** — [Duas páginas digitalizadas sintéticas](../tests/ocr.test.js) a 200 dpi. A extração uniu quatro espaços, com 4 erros em 293 caracteres e 8 em 52 palavras. Foram 354 ms por página. O Ghostscript existente ocupa 27.828.224 bytes e o modelo português adiciona 1.392.239 bytes comprimidos.
  - **Aceite** — Gerar um PDF pesquisável a partir de páginas digitalizadas em português, medir erros sobre uma amostra conhecida e registrar tamanho do motor e tempo por página.

- [x] **UC-44 · Encadear operações em um fluxo reutilizável** — Impacto alto para uso recorrente · Esforço G · Depende de UC-09, UC-11 e UC-17
  - **Resultado local** — [Fluxo de imagens](../tests/flows.test.js) testado com duas entradas válidas e uma corrompida. Lote, retomada e configuração persistente também passaram pelo [Electron](../tests/electron-smoke.cjs).
  - **Aceite** — Salvar um fluxo de redimensionar, converter e renomear. Aplicá-lo a um lote e identificar em qual etapa um item falhou. Preservar as entradas e remover os intermediários descartáveis.

- [x] **UC-45 · Monitorar pastas para conversão automática** — Impacto alto para uso recorrente · Esforço G · Depende de UC-28 e UC-44
  - **Resultado local** — Foram testados bloqueio de escrita, pastas sobrepostas, arquivo antigo, retomada e saída única. O [monitor](design/fluxos.png) acompanha uma pasta por sessão, sem subpastas.
  - **Aceite** — Executar o fluxo escolhido quando um arquivo terminar de ser copiado para uma pasta monitorada. Evitar duplicatas e ciclos com a pasta de saída. Permitir pausar e inspecionar falhas.

## Verificação de cada entrega

- Reproduzir o caso de aceite com amostras descartáveis. Incluir teste de regressão quando houver mudança de comportamento.
- Rodar `npm test` e, para alterações de interface ou IPC, `npm run test:ui`. Conferir o resultado salvo, além do estado exibido.
- Para mudanças de distribuição, rodar `npm run dist:public` e `npm run verify:public`. Conferir a Full apenas para uso local com `npm run dist` e `npm run verify:dist`.
- Preservar originais e saídas anteriores, revisar mensagens de erro e atualizar o [guia de uso](design/README.md) quando o fluxo mudar.
