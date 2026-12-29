# Distribuição do Universal Converter para Windows

O Universal Converter é gratuito e de código aberto. A licença ISC do projeto acompanha o repositório em `LICENSE` e as novas compilações em `resources/Universal-Converter-LICENSE.txt`.

A beta é destinada a testes. O inventário de cada compilação fica em `resources/third-party/inventory.json`. Ele inclui as versões presentes no ASAR, origens, licenças, hashes dos motores e referências aos avisos. Os caminhos abaixo partem da pasta de instalação.

| Componente | Material incluído e origem | Verificação para distribuição |
| --- | --- | --- |
| Electron e Chromium | MIT e avisos individuais em `resources/third-party/electron-LICENSE.txt` e `LICENSES.chromium.html`. [Electron](https://github.com/electron/electron) | Preservar os dois arquivos. |
| Sharp e libvips | Apache-2.0 e LGPL-3.0 ou posterior. Versões nativas e termos individuais em `libvips-versions.json` e `libvips-README.md`. [Sharp](https://github.com/lovell/sharp) | Preservar os avisos, conferir os fontes correspondentes e a substituição das bibliotecas compartilhadas. |
| PDF-lib e dependências JavaScript | [PDF-lib](https://github.com/Hopding/pdf-lib) e demais módulos do ASAR constam no inventário e nos textos de licença adjacentes. | Conferir entradas sem texto de licença e versões a cada compilação. |
| LibreOffice | A distribuição x64 traz termos próprios em `resources/bin/win/lo/App/libreoffice`, incluindo LICENSE.html, license.txt e NOTICE. [Licenças do projeto](https://www.libreoffice.org/about-us/licenses/) | A imagem administrativa foi reduzida para conversão local. Revisar fontes, extensões, DLLs de runtime e componentes mantidos. |
| FFmpeg e FFprobe | O pacote de Gyan informa GPL v3, configuração de compilação e [revisão de origem](https://github.com/FFmpeg/FFmpeg/commit/74e4393595) em `resources/bin/win/ffmpeg/README.txt`. O arquivo LICENSE acompanha os executáveis. | Conferir os fontes exatos de FFmpeg e das bibliotecas externas e a forma de disponibilizá-los junto à distribuição. [Orientações do projeto](https://ffmpeg.org/legal.html) |
| Ghostscript | Os binários do repositório são identificados por SHA-256. LICENSE e COPYING vieram do [arquivo fonte 10.06.0](https://github.com/ArtifexSoftware/ghostpdl-downloads/releases/tag/gs10060) e ficam em `resources/bin/win/gs`. | Confirmar a procedência dos binários e a opção aplicável entre AGPL e contrato comercial com a [Artifex](https://artifex.com/licensing/). |
| OCR em português | Modelo [Tessdata Best convertido para inteiros](https://github.com/naptha/tessdata), distribuído em `@tesseract.js-data/por` 1.0.0. [Licença do modelo de origem](https://github.com/tesseract-ocr/tessdata_best/blob/main/LICENSE) em `resources/third-party/tessdata-LICENSE.txt`. | Preservar o aviso Apache-2.0 e conferir o hash de `resources/bin/win/ocr/por.traineddata.gz`. |
| Inter e Lucide | SIL OFL 1.1 e ISC com partes MIT. Avisos incluídos em `resources/third-party`. A versão exata da fonte usada não consta do arquivo de licença. | Identificar o arquivo pelo hash e manter os textos de atribuição. |

## Pendências de publicação estável

Falta confirmar o regime de distribuição de Ghostscript, os fontes correspondentes das bibliotecas e os direitos de redistribuição das fontes e runtimes do Office. O inventário técnico registra o material encontrado. A licença ISC do aplicativo não altera as licenças dos componentes incorporados. A revisão permanece aberta até documentar as decisões do responsável pela publicação.
