# Validação da versão para Windows x64

## Preparação e assinatura

A compilação normal de teste usa `npm ci`, `npm run dist` e `npm run verify:dist`. A verificação confere os fontes do ASAR, a versão, o inventário, os motores, o SHA-512 do instalador, a interface e as 26 operações. As dependências do Electron podem baixar o executável no primeiro uso. Prepare o ambiente com rede antes da rodada offline.

Para uma versão assinada, use o ambiente privado de assinatura do editor. Configure a credencial do electron-builder, por exemplo `CSC_LINK` e `CSC_KEY_PASSWORD` por meio do gerenciador de segredos, e defina `UC_PUBLISHER_THUMBPRINT` com a impressão digital esperada para conferir a identidade. Não grave a chave, a senha ou o certificado privado no repositório.

```powershell
npm ci
npm run dist:signed
npm run verify:dist
```

Interrompa a preparação se algum comando falhar. O script [check-signature.ps1](../scripts/check-signature.ps1) exige assinatura Authenticode válida, carimbo de tempo e o mesmo certificado no aplicativo e no instalador. Confere a versão de arquivo do executável com o package.json, incluindo o sufixo beta. Confira também o nome do editor na caixa de propriedades do Windows e a versão no menu lateral do aplicativo. A [revisão dos componentes de terceiros](distribuicao.md) deve estar concluída antes da publicação estável.

## Roteiro em máquina descartável

Registre a versão do Windows, o tipo da conta, as versões anterior e candidata, o editor, o SHA-256 do instalador, o resultado por etapa e qualquer erro. Use cópias de arquivos de teste. Faça duas rodadas a partir de um sistema limpo, uma para instalação nova e outra para atualização.

- [ ] Instalar por usuário comum em Windows x64 sem Office, Ghostscript ou FFmpeg globais. Conferir a inicialização, a versão e o editor.
- [ ] Desligar a rede. Arrastar arquivos com espaços e acentos do Explorer para a janela. Converter nos destinos padrão e manual. Abrir as saídas e conferir tamanhos e conteúdo.
- [ ] Conferir a navegação com Tab, Shift + Tab, Esc, Ctrl + O, Ctrl + K, Ctrl + Enter, Ctrl + 1, Ctrl + 2 e F1. Usar o Narrador para verificar foco, nomes dos controles, estados, erros e retorno do foco após fechar os diálogos.
- [ ] Pausar e cancelar durante um vídeo longo. Verificar a preservação de uma saída de mesmo nome, a limpeza dos temporários e a retomada da fila.
- [ ] Em volume descartável com espaço limitado, provocar falta de espaço. Repetir em uma pasta de teste sem permissão de escrita. Conferir aviso e ausência de saídas parciais. Corrigir o destino, repetir as falhas e abrir os resultados.
- [ ] Na rodada de atualização, instalar a versão anterior, converter arquivos e guardar os hashes com `Get-FileHash`. Atualizar por cima com a candidata. Conferir a migração dos ajustes, a nova versão e os hashes das saídas anteriores.
- [ ] Desinstalar pelo Windows, confirmar que o aplicativo saiu da lista e comparar os hashes das saídas novamente.

### Verificação automatizada da pasta instalada

Na máquina de teste com os pré-requisitos do projeto, prepare a mesma revisão com `npm ci` e execute uma vez `npm run test:ui` com rede. Depois de instalar o aplicativo, desligue a rede e informe a pasta que contém o executável. Ajuste o exemplo conforme o diretório escolhido no instalador.

```powershell
$instalacao = Join-Path $env:LOCALAPPDATA 'Programs\Universal Converter'
npm run test:ui -- --installed "$instalacao"
npm run test:bundle -- --installed "$instalacao"
```

O teste de interface usa o Electron de desenvolvimento com a interface do pacote e diálogos simulados. O teste das operações extrai o ASAR, usa somente os motores locais da instalação e restringe o PATH ao System32. Os dois usam perfis temporários. A rodada manual cobre o executável instalado e a integração nativa com o Windows.

## GitHub Actions no Windows

O [workflow do Windows](../.github/workflows/windows.yml) instala o lockfile e roda os testes e a interface em pushes para `dev` e `main`, pull requests, tags de versão e execuções manuais. A montagem do instalador ocorre em `main`, tags e execuções manuais. O job roda em um segundo ambiente e monta uma distribuição sem assinatura ou publicação.

No [PR temporário #2](https://github.com/matheusalbinommarques-netizen/converter/pull/2), a [falha intencional](https://github.com/matheusalbinommarques-netizen/converter/actions/runs/52625618874) foi o único erro entre 69 testes. Após a correção, a [execução seguinte](https://github.com/matheusalbinommarques-netizen/converter/actions/runs/52625825425) passou nos 69 testes e na interface. Fechamos o PR sem incorporar o teste de controle à `dev`.

A primeira rodada revelou duas diferenças de ambiente. O FFprobe do npm omitiu a duração do GIF e o Windows apresentou dois nomes para a mesma pasta temporária. O teste passou a somar os tempos de cada quadro e a comparar o caminho resolvido pelo Windows. Houve também um tempo esgotado ao importar uma pasta no Electron. A [reexecução do mesmo commit](https://github.com/matheusalbinommarques-netizen/converter/actions/runs/52625575492/attempts/2) passou sem mudanças no código. Se o problema se repetir, registrar o conteúdo da janela de importação e a contagem de arquivos.

A montagem em ambiente independente expôs a ausência de `node_modules/electron/dist/LICENSE`. A cópia dos avisos passou a usar a licença do Electron presente na distribuição. O verificador confere o conteúdo das licenças do aplicativo e do Electron.

O [push na dev](https://github.com/matheusalbinommarques-netizen/converter/actions/runs/52626245537) e a [execução manual completa](https://github.com/matheusalbinommarques-netizen/converter/actions/runs/52626244344) passaram na revisão `ab9effa`. Foram 68 testes, interface a partir dos fontes e do pacote, 62 arquivos conferidos no ASAR e 26 operações com os motores empacotados. A compilação sem publicação gerou um instalador de 328.148.540 bytes com SHA-256 `118f371f9b0f6ef02b3f9eeaf21e10f9bf91cadb8acc8854f9d20a83ce66fdf2`. O workflow não salva o instalador como artefato. A rede permaneceu disponível no runner e a instalação interativa continua pendente.

## Registro local da beta 4

O instalador `UniversalConverter-Setup-1.0.0-beta.4-x64.exe` tem 376.852.737 bytes e SHA-256 `311213bd1ee66a27f8006ea5f4aa025bdfef3e6603d91690555de7c1415aabda`. Compilação Full local pelo electron-builder com os motores já preparados, `ELECTRON_BUILDER_COMPRESSION_LEVEL=3` e publicação desativada. O Windows identificou a versão 1.0.0-beta.4 e o estado `NotSigned` no instalador e no aplicativo.

- [x] TypeScript e 68 testes aprovados em `npm test`, incluindo cortes, importação do atlas pelo Phaser, OCR e automação.
- [x] Interface no Electron a partir dos fontes e do ASAR em 1280 × 820, 1024 × 700 e 820 × 600. Reprodução, seleção de trecho, traçado, fluxo de imagens, pasta monitorada e preferências com acesso ao servidor de atualizações simulado.
- [x] Verificação do manifesto, SHA-512 do instalador, 62 arquivos do projeto no ASAR, inventário, licença e hash do modelo português. A leitura do 7z embutido no NSIS encontrou 5.974 arquivos e 1.278.713.075 bytes. O ASAR e o modelo de OCR extraídos do instalador são idênticos aos testados na pasta de distribuição.
- [x] Todas as 26 operações passaram em `npm run verify:dist` com o código extraído do ASAR e os motores do pacote completo.
- [x] Limpeza do menu do Explorer pelo código NSIS em uma chave descartável para 21 extensões.
- [ ] Validação externa com certificado do editor e Windows limpo. Os testes locais não instalaram nem atualizaram o aplicativo do usuário.

## Atualização entre versões assinadas

A opção em **Preferências → Atualizações** vem desativada. A consulta manual ou automática lê `latest.yml` da última versão estável no GitHub do projeto. O manifesto precisa conter a versão numérica, o caminho `UniversalConverter-Setup-X.Y.Z-x64.exe` e o SHA-512 do instalador. O download usa a tag `vX.Y.Z`. A automatização busca e baixa o pacote, com instalação somente após confirmação.

O [atualizador](../infra/updates.js) usa [Get-AuthenticodeSignature](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.security/get-authenticodesignature) e exige assinaturas válidas com carimbo de tempo, o mesmo certificado no aplicativo e no instalador e a versão de arquivo prevista. Uma troca de certificado exige atualização manual com verificação do novo editor. O hash e a assinatura são verificados novamente antes de executar o instalador.

Os [testes locais](../tests/updates.test.js) usam respostas controladas e simulam assinatura e lançamento. Para concluir UC-40, registrar as evidências abaixo em Windows limpo com duas versões assinadas pelo editor.

- [ ] Criar um perfil fixado e um fluxo, mudar o tema e o paralelismo e converter uma imagem. Guardar o hash do resultado e fechar o aplicativo.
- [ ] Iniciar sem internet e conferir uso normal. Reconectar, consultar a versão, adiar e reabrir. Confirmar que o adiamento persiste.
- [ ] Interromper a conexão durante o download. Confirmar que o pacote incompleto não abre, repetir a verificação e baixar o arquivo inteiro.
- [ ] Conferir a versão e o certificado, iniciar uma conversão e verificar o bloqueio da instalação. Repetir com uma fila pausada com itens pendentes e com o monitor ativo.
- [ ] Concluir a fila e parar o monitor. Confirmar a instalação. Desligar a rede, abrir a nova versão, conferir o perfil, fluxo, preferências e o hash do resultado e converter novamente.

## Registro local da beta 3

O instalador `UniversalConverter-Setup-1.0.0-beta.3-x64.exe` tem 375.471.207 bytes e SHA-256 `6a9deda6e6b454e89c2a9d36a4802cfc539a87f0ac0b78b733a87850c088c6b4`. A compilação local usou os motores já preparados e `ELECTRON_BUILDER_COMPRESSION_LEVEL=3`. O aplicativo e o instalador mostram a versão de arquivo 1.0.0-beta.3 e estão sem assinatura. Não houve publicação.

- [x] Verificação de contratos em TypeScript, cinco casos negativos e 53 testes Node. Uma execução anterior atingiu o limite de tempo no FFprobe. A repetição completa passou sem alterar o limite.
- [x] Interface nos três tamanhos e nos dois temas, com pasta, nomes, colisões, metas, recuperação, processamento simultâneo, edição do PDF e entrega da seleção ao Electron.
- [x] Verificação do manifesto e de 52 arquivos do projeto no ASAR, com 19 de 19 operações aprovadas usando os motores do pacote.
- [x] Integridade dos 5.972 arquivos internos do instalador e igualdade dos hashes do executável, do ASAR e do inventário extraídos com os da pasta testada.

## Integração da beta 3 com o Explorer

O menu é opcional e fica desligado por padrão. A integração usa verbos do Explorer em `HKCU\Software\Classes\SystemFileAssociations` para cada extensão suportada. Cada comando envia uma operação ou o identificador de um favorito e o caminho selecionado. A janela reúne as solicitações e abre a revisão. O menu usa o modelo de seleção [Player do Windows](https://learn.microsoft.com/en-us/windows/win32/shell/how-to-employ-the-verb-selection-model). Para lotes maiores, use a importação por pasta.

- [x] Conferir perfis por extensão, espaços e acentos em caminhos. Importar e remover as chaves em área temporária do registro sem alterar as associações do usuário.
- [x] Simular a entrega de uma seleção múltipla à janela do Electron e comprovar a abertura para revisão sem conversão automática.
- [x] Comparar todas as chaves com as instruções de limpeza do [desinstalador NSIS](../build/installer.nsh).
- [x] Compilar e executar a macro NSIS com prefixo de registro descartável. As 20 chaves foram removidas. Para reproduzir, use `node tests/explorer-cleanup.cjs "C:\caminho\makensis.exe"` com o compilador NSIS da compilação.
- [ ] Na rodada manual da UC-16, ativar a integração em Preferências e conferir o menu nativo. Abrir um arquivo e uma seleção múltipla, editar um favorito e desativar o menu. Reativar e confirmar a remoção após desinstalar a versão nessa conta de teste.

## Registro local da beta 2

O instalador local `UniversalConverter-Setup-1.0.0-beta.2-x64.exe` tem 326.726.180 bytes e SHA-256 `ed4bf9f98d8935b594316df69c62ee55539bea34a0bdfcb1a1e1abbf02154a60`. O Windows indica `NotSigned` para os dois executáveis. Ambos mostram a versão de arquivo `1.0.0-beta.2`.

- [x] Verificar com `npm run verify:dist` os 43 arquivos do projeto no ASAR, as licenças, o manifesto do instalador, a interface e as 17 operações usando os motores do pacote.
- [x] Extrair o arquivo interno `app-64.7z` do instalador e testar a integridade de 5.972 arquivos. Os hashes de `Universal Converter.exe`, `resources/app.asar` e `resources/third-party/inventory.json` coincidem com os arquivos da pasta testada.

- [x] Dependências em pasta separada com `npm ci`, 42 testes Node e teste do Electron em 1280 × 820, 1024 × 700 e 820 × 600. Temas claro e escuro, atalhos, perfil personalizado, lote de 50 entradas e repetição das duas falhas.
- [x] Cancelamento real do FFmpeg e preservação de arquivos anteriores. Falhas de permissão e espaço simuladas durante a gravação de um par PNG e JSON, seguidas de recuperação.
- [x] Conferir a origem do Ghostscript. O Windows validou a assinatura de Artifex Software, Inc. no instalador [gs10060w64.exe](https://github.com/ArtifexSoftware/ghostpdl-downloads/releases/download/gs10060/gs10060w64.exe), SHA-256 `8d552205c0fe87a16bac2f377c8a1b090cfcbb610db7c281bd6a646b39c9c468`. Os hashes dos dois binários extraídos correspondem aos de `bin/win/gs` registrados no [manifesto](../scripts/engines.json). A escolha de licença para distribuição segue pendente.
- [ ] Executar a matriz manual acima em Windows limpo e anexar os resultados. A máquina de desenvolvimento não fornece essa evidência.
