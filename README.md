# Universal Converter

Aplicativo gratuito e de código aberto para Windows x64 que converte arquivos no computador. São **26 operações** e **22 perfis padrão**, além dos perfis personalizados, para imagens, áudio, vídeo, documentos e spritesheets.

**[Baixar a beta 1 para Windows x64](https://github.com/matheusalbinommarques-netizen/converter/releases/tag/v1.0.0-beta.1)** · O instalador inclui os motores de conversão e ainda não tem assinatura digital. O código deste repositório já prepara a **1.0.0-beta.4** para testes locais.

![Tela inicial do Universal Converter](docs/design/claro.png)

[Ver tema escuro](docs/design/escuro.png) · [Comparar imagem](docs/design/comparacao.png) · [Atividade](docs/design/atividade.png) · [Guia visual e atalhos](docs/design/README.md) · [Desempenho e instalação](docs/design/desempenho.md)

## Como usar

1. Arraste arquivos ou pastas para a janela ou pressione **Ctrl + O**. Para começar pelo formato, use **Ctrl + K** e procure uma operação como “GIF” ou “PDF”.
2. Em **Básico**, confira o formato e as dimensões. Em **Avançado**, defina as metas de tamanho ou ajuste a compressão. Use **Destino** para escolher a pasta e conferir os nomes de saída. Em **Converter imagem**, use **Comparar** para conferir o tamanho e a aparência do resultado antes de salvar.
3. Para reutilizar os ajustes, abra **Meus perfis** e escolha **Salvar ajustes atuais**. Fixe o perfil para exibi-lo nos atalhos. Os arquivos de entrada e a pasta de saída ficam fora do perfil.
4. Pressione **Ctrl + Enter**. Em **Atividade**, acompanhe cada lote, abra os resultados ou escolha **Repetir falhas**. **Pausar fila** deixa a conversão atual terminar. **Cancelar** interrompe a tarefa selecionada, imediatamente ou ao fim da etapa atual, antes de salvar as saídas.

Para recortar áudio ou vídeo, selecione um arquivo, marque os limites na [prévia](docs/design/corte-video.png) e use **Reproduzir trecho**. Para repetir um trabalho de imagem, defina largura, formato e nome de saída. Em [Fluxos](docs/design/fluxos.png), salve os ajustes e escolha **Executar lote** ou **Monitorar pasta**.

O destino automático fica em `Downloads\Mídias convertidas`, com subpastas por operação. A pasta escolhida manualmente e o histórico duram até fechar o aplicativo. Se o nome já existir, a fila numera a nova saída. A opção **Lembrar ajustes de cada operação** usa `%USERPROFILE%\.converter\config.json`.

## Conversões disponíveis

| Entrada | O que você pode gerar |
| --- | --- |
| JPG, JPEG, PNG ou WebP | WebP, JPG, PNG, PDF, SVG com bitmap ou contornos editáveis, ICO e favicons, pixel art, spritesheet e atlas de texturas |
| GIF | Spritesheet PNG e JSON com os tempos de cada quadro ou quadros PNG numerados |
| MP4, MKV, AVI, MOV ou WebM | MP4, WebM, MKV, GIF, MP3 ou spritesheet com PNG e JSON |
| MP3, WAV, OGG, FLAC, AAC, M4A ou WMA | MP3, WAV, FLAC, OGG, AAC ou M4A |
| PDF | Unir, dividir por intervalo, reordenar e reduzir PDFs, exportar imagens por página ou criar PDF pesquisável com OCR em português ou gerar DOCX com possíveis diferenças de layout e sem OCR |
| DOCX, PPTX ou XLSX | PDF. Para apresentações e planilhas, também há uma imagem por página exportada |
| Spritesheet PNG ou WebP | MP4. Mantenha o JSON ao lado da folha para recuperar a grade e a velocidade originais |

A integração com o Explorer é opcional. Em **Preferências**, ative o menu para abrir arquivos com uma operação compatível ou um perfil fixado. O conversor sempre abre uma revisão antes de enviar à fila. Ali também é possível escolher de uma a quatro imagens simultâneas. Veja as [medições de desempenho](docs/desempenho-p2.md).

Em **Preferências → Atualizações**, a consulta e o download automáticos são opcionais e vêm desativados. A beta local sem assinatura bloqueia a instalação automática. Veja a [validação do atualizador](docs/validacao-windows.md#atualização-entre-versões-assinadas) e as [medições de distribuição, GPU e OCR](docs/desempenho-p3.md).

Durante o processamento, o aplicativo registra entradas e ajustes em `%USERPROFILE%\.converter\queue.jsonl`. Se houver interrupção, a próxima inicialização oferece retomada, revisão e descarte. O registro é removido quando a fila e as pendências de recuperação se esvaziam.

## Ambiente de desenvolvimento

Use Windows x64 com Git, Node.js 24 x64, npm, `curl.exe` e Windows Installer. Execute na raiz de um clone novo. O primeiro preparo requer internet. As conversões usam arquivos e motores locais.

```powershell
npm ci
npm run prepare:runtime
npm start
npm test
npm run test:ui
```

Para gerar o pacote completo e verificar o conteúdo, execute após `npm ci`:

```powershell
npm run dist
npm run verify:dist
```

Os comandos `dist` e `dist:dir` já executam a preparação dos motores. O [manifesto](scripts/engines.json) fixa as versões, origens e hashes SHA-256. O Ghostscript vem do Git. O preparo verifica os downloads em `node_modules/.cache`, extrai o LibreOffice x64 sem instalar a suíte no sistema e prepara o FFmpeg e o FFprobe em `build/runtime`. Nenhum perfil ou pasta pessoal do Office é necessário. Em caso de divergência no cache, remova apenas o arquivo indicado pelo erro e repita o preparo.

O instalador NSIS e a pasta `win-unpacked` ficam em `dist/p3`. Para gerar só a pasta, use `npm run dist:dir` e confira com `node scripts/check-build.cjs`. O teste do Electron usa um perfil descartável e substitui os diálogos de arquivo e pasta. O teste das 26 operações extrai o ASAR em uma pasta temporária, restringe o PATH ao System32 e gera as próprias amostras com os motores do pacote. Para validar o uso desconectado em um Windows limpo, desligue a rede após a compilação e repita ambos os testes.

O [fluxo do Windows](.github/workflows/windows.yml) testa cada PR e valida o pacote em main, nas tags de versão e em execuções manuais. Para preparar uma distribuição, consulte o [inventário e a revisão de licenças](docs/distribuicao.md) e o [roteiro de assinatura e validação](docs/validacao-windows.md).

## Licença

O código do Universal Converter está disponível sob a [licença ISC](LICENSE). Os motores, bibliotecas, ícones e fontes incluídos no instalador têm licenças próprias. Consulte o [inventário de terceiros e as pendências de distribuição](docs/distribuicao.md).

## Estrutura do projeto

- `main.js` gerencia a janela, o acesso a arquivos e a fila. `preload.js` expõe as operações permitidas à interface.
- `index.html` e `ui/` contêm a interface local, incluindo fontes, ícones e o catálogo.
- `core/` orquestra as conversões. `infra/` resolve os motores, cria os arquivos temporários e preserva resultados anteriores.
- `contracts/` tipa as operações, a fila e a API do preload. `npm run typecheck` roda automaticamente em `npm test`.
- `tests/` cobre configurações, fila, saídas, formatos e fluxos da janela.
- O [backlog priorizado](docs/05-backlog-priorizado.md) organiza as próximas melhorias por impacto, esforço e dependências.
- A [auditoria 360](docs/auditoria-360/index.html) retrata o ponto de partida, anterior à reformulação.
