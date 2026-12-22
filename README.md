# Universal Converter

Aplicativo para Windows x64 que converte arquivos no computador. São **17 operações** e **20 perfis** para imagens, áudio, vídeo, documentos e spritesheets.

**[Baixar a versão de teste para Windows x64](https://github.com/matheusalbinommarques-netizen/converter/releases/tag/v1.0.0-beta.1)** · O instalador inclui os motores de conversão e ainda não tem assinatura digital. A interface exibe a versão 1.0.0.

![Tela inicial do Universal Converter](docs/design/claro.png)

[Ver tema escuro](docs/design/escuro.png) · [Comparar imagem](docs/design/comparacao.png) · [Atividade](docs/design/atividade.png) · [Guia visual e atalhos](docs/design/README.md) · [Desempenho e instalação](docs/design/desempenho.md)

## Como usar

1. Arraste os arquivos para a janela ou pressione **Ctrl + O**. Para começar pelo formato, use **Ctrl + K** e procure uma operação como “GIF” ou “PDF”.
2. Confira o perfil, a ordem dos arquivos e a pasta de saída. Em **Converter imagem**, use **Comparar** para conferir o tamanho e a aparência do resultado antes de salvar.
3. Pressione **Ctrl + Enter**. Em **Atividade**, acompanhe a fila, abra os resultados ou repita uma conversão que falhou. **Pausar fila** conclui a tarefa atual antes de aguardar.

O destino automático fica em `Downloads\Mídias convertidas`, com subpastas por operação. A pasta escolhida manualmente e o histórico duram até fechar o aplicativo. Se o nome já existir, a fila numera a nova saída. A opção **Lembrar ajustes de cada operação** usa `%USERPROFILE%\.converter\config.json`.

## Conversões disponíveis

| Entrada | O que você pode gerar |
| --- | --- |
| JPG, JPEG, PNG ou WebP | WebP, JPG, PNG, SVG com o bitmap incorporado, PDF em ordem ou spritesheet com PNG e JSON |
| MP4, MKV, AVI, MOV ou WebM | MP4, WebM, MKV, GIF, MP3 ou spritesheet com PNG e JSON |
| MP3, WAV, OGG, FLAC, AAC, M4A ou WMA | MP3, WAV, FLAC, OGG, AAC ou M4A |
| PDF | Uma imagem por página ou DOCX, com possíveis diferenças de layout e sem OCR |
| DOCX, PPTX ou XLSX | PDF. Para apresentações e planilhas, também há uma imagem por página exportada |
| Spritesheet PNG ou WebP | MP4. Mantenha o JSON ao lado da folha para recuperar a grade e a velocidade originais |

## Ambiente de desenvolvimento

Use Windows x64, Node.js 24 e npm. O ambiente local tem componentes externos em `bin/win`, alguns ainda fora do Git. Um clone sem esses arquivos não reproduz todas as operações. Para PDF, confira `gs/gswin64c.exe` e `gs/gsdll64.dll`. Para documentos, confira a árvore `lo/App/libreoffice`. Os testes podem usar o FFmpeg de `bin/win/ffmpeg` ou os pacotes de desenvolvimento do npm.

```powershell
npm ci
npm start
npm test
npm run test:ui
```

`npm run dist:dir` gera o aplicativo sem instalador. `npm run dist` gera também o instalador NSIS em `dist/novo-visual`. A preparação baixa uma vez a distribuição compartilhada de FFmpeg e FFprobe, verifica o SHA-256 e reutiliza o arquivo em cache. Para conferir os recursos empacotados após a compilação, execute `npm run test:ui -- --bundle`. Os testes de interface usam um perfil descartável e substituem a escolha nativa de arquivos e pastas.

Para repetir a conferência de tamanho, fontes, motores e integridade do instalador, use `node scripts/check-build.cjs --installer`. Depois de `npm run dist:dir`, use `node scripts/check-build.cjs` sem a opção de instalador.

## Estrutura do projeto

- `main.js` gerencia a janela, o acesso a arquivos e a fila. `preload.js` expõe as operações permitidas à interface.
- `index.html` e `ui/` contêm a interface local, incluindo fontes, ícones e o catálogo.
- `core/` orquestra as conversões. `infra/` resolve os motores, cria os arquivos temporários e preserva resultados anteriores.
- `tests/` cobre configurações, fila, saídas, formatos e fluxos da janela.
- A [auditoria 360](docs/auditoria-360/index.html) retrata o ponto de partida, anterior à reformulação.
