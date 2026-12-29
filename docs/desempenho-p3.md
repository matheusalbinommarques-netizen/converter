# Edições, vídeo e OCR na P3

## UC-41 · Decisão de distribuição

Manter a edição Full offline. A Lite experimental economizou 162,4 MB de download (43%) e 647,5 MB em disco, com extração bem mais rápida. Esse ganho vem da retirada do LibreOffice, necessário às conversões de DOCX, PPTX e XLSX e à exportação de PDF para DOCX. Por enquanto há uma única edição para instalar e validar. Uma segunda exigiria filtrar o catálogo, perfis e atalhos do Explorer conforme os componentes instalados, testar transições entre edições e manter duas cadeias de atualização. Um módulo sob demanda também exigiria verificar a integridade, a assinatura e a compatibilidade de cada download.

| Medição local | Lite experimental | Full |
| --- | ---: | ---: |
| Arquivo 7z em bytes | 212.489.192 | 374.872.650 |
| Instalado em bytes, sem atalhos ou perfil | 629.722.696 | 1.277.257.585 |
| Arquivos | 101 | 5.972 |
| Extração para uma pasta vazia | 2,57 s | 28,04 s |
| Primeira imagem pela fila | 1,31 s | 1,05 s |

O [ensaio](../tests/editions.cjs) usa a mesma pasta de referência para as duas medições. Execute `node tests/editions.cjs dist/p2/win-unpacked` para a base beta 3 acima ou passe a pasta da versão desejada. As duas variantes usam 7-Zip com compressão 3 e ignoram caches Python. A Lite omite somente a pasta lo. A extração mede a etapa de cópia e descompressão da instalação. Não inclui a interação com o assistente NSIS, o registro e a criação de atalhos. Um processo novo converte um PNG sintético de 1920 × 1080 para WebP de 3.788 bytes em cada edição. Uma execução por edição, Lite primeiro, sem controle do cache do Windows. A diferença de 0,26 s não demonstra vantagem consistente na primeira conversão.

Para habilitar as operações de Office em uma máquina com a variante reduzida, instale a Full completa na mesma pasta, com o aplicativo fechado. O instalador completo pode ser levado em uma unidade externa. Não há instalador Lite publicado nem suporte à instalação avulsa de DLLs. A troca pelo instalador faz parte da validação pendente em Windows limpo.

## UC-42 · Aceleração H.264

O [ensaio de vídeo](../tests/gpu-benchmark.cjs) usa 900 quadros sintéticos de 1280 × 720, 30 s, e compara a saída decodificada com a entrada. Resultados na máquina local, com parâmetro de qualidade 23.

| Codificador | Tempo | Bytes | PSNR |
| --- | ---: | ---: | ---: |
| CPU, libx264 | 3,94 s | 11.391.903 | 44,52 dB |
| Radeon RX 580, AMF | 4,34 s | 19.311.781 | 49,45 dB |

Os controles de qualidade dos codificadores têm escalas diferentes. A GPU gerou um arquivo maior e com PSNR maior, sem reduzir o tempo neste teste. A CPU continua padrão. A opção de GPU tenta os codificadores compatíveis e retorna à CPU em caso de falha. O modo de tamanho alvo mantém a codificação por software. NVENC e QSV não foram medidos neste equipamento.

## UC-43 · PDF pesquisável em português

O [teste de OCR](../tests/ocr.test.js) compara o texto extraído de duas páginas sintéticas com a transcrição de referência. A 200 dpi, 354 ms por página, foram 4 erros em 293 caracteres (1,37%) e 8 em 52 palavras (15,38%). A perda de espaços juntou palavras. Essa amostra controlada não mede a precisão em fotos, manuscritos ou páginas degradadas.

O [dispositivo PDF OCR do Ghostscript](https://ghostscript.readthedocs.io/en/latest/Devices.html) reutiliza os binários existentes de 27.828.224 bytes e rasteriza as páginas. O modelo de português adiciona 1.392.239 bytes comprimidos. A conversão não requer rede. Mantenha a fonte original para preservar texto preexistente, links e elementos vetoriais.
