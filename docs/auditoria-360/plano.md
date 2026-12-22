# Decisão de produto e plano de execução

**A proposta mais promissora é um conversor para Windows em que a pessoa consegue prever, conferir e repetir um lote local.** Uso offline, integridade dos arquivos e resultado verificável são os três compromissos. As spritesheets oferecem um segundo motivo para voltar, especialmente para quem produz animação e jogos.

## O que preservar

A separação entre preload, fila, regras e integrações já permite testar motores reais fora do Electron. A fila sequencial manteve a ordem e continuou após um arquivo ausente. O perfil temporário do LibreOffice é um padrão reutilizável. A tela local passou a encaminhar corretamente opções manuais de imagem que a dev perdia. O aviso de perda na conversão PDF → DOCX e a indicação de bitmap em SVG dão um bom exemplo de como explicar limites.

Preservaria essas peças e faria mudanças incrementais. A interface pode continuar em JavaScript e HTML, separando catálogo, estado, renderização da fila e estilos. Nenhuma evidência desta rodada justifica trocar de framework ou reescrever os motores.

## Referências de produto

Comparação documental de seis produtos, sem instalar ou medir os concorrentes. As decisões abaixo são hipóteses para o Converter.

| Referência oficial | Recurso documentado | Experimento proposto |
| --- | --- | --- |
| [File Converter, de Tichau](https://github.com/Tichau/FileConverter) | Conversão pelo menu de contexto do Explorer | Depois de tornar as saídas seguras, testar um atalho que abre uma prévia já preenchida. |
| [XnConvert](https://www.xnview.com/en/xnconvert/) | Ações em lote e predefinições reutilizáveis | Salvar “Fotos para o site” com tamanho e formato, sem gravar os nomes de entrada. |
| [Shutter Encoder](https://www.shutterencoder.com/documentation/) | Fila de renderização, presets e variáveis nos nomes | Mostrar os nomes que serão criados e permitir repetir só os itens com falha. |
| [PDF24 Creator](https://tools.pdf24.org/en/creator) | Operações de PDF offline e em lote no Windows | Oferecer revisão de páginas e comprovar uso desconectado em uma instalação limpa. |
| [Aseprite](https://aseprite.org/docs/sprite-sheet/) | Importação com dimensões e deslocamento definidos, exportação de quadros | Exibir a grade inferida e permitir corrigir linhas, colunas e recorte antes da reconstrução. |
| [TexturePacker](https://www.codeandweb.com/texturepacker) | Prévia da animação durante ajustes de alinhamento | Validar ordem e cadência com uma prévia pequena antes de gerar a folha inteira. |

## Oportunidades além dos defeitos

O esforço relativo considera a mudança isolada. Pequeno cabe em um componente, médio atravessa módulos e grande afeta motores, pacote ou vários fluxos. Nenhum recurso nesta lista foi implementado ou validado com pessoas.

| Ideia | Benefício e evidência | Alternativa e risco | Dependência e medida de sucesso |
| --- | --- | --- | --- |
| O1 · Escolher arquivos primeiro · médio | Reduzir a decisão entre 17 opções. A seleção atual aceita combinações inválidas. | Manter também o modo por operação para lotes repetitivos. A detecção pode errar em arquivos mistos. | Catálogo único. Comparar tempo até o resultado no primeiro e no quinto lote. |
| O2 · Revisão do destino · médio | Evitar colisões e erros na ordem das páginas. Antecipar nome, pasta, quantidade e mudanças. | Começar com lista e reordenação por teclado. Miniaturas podem atrasar lotes grandes. | Publicação segura. Duas fotos homônimas distintas e três páginas fora de ordem chegam ao destino correto. |
| O3 · Recibo de conversão · pequeno | Comprovar resultado com tamanho inicial e final, dimensões, páginas ou duração. Exibir o que foi perdido. | Mostrar um resumo compacto e detalhes sob demanda. Evitar porcentagens de qualidade sem fundamento. | Metadados validados pelo motor. A pessoa identifica o item com falha e localiza os demais sem ajuda. |
| O4 · Predefinições por objetivo · médio | Substituir siglas iniciais por intenções como “WebP para site”, “vídeo sem áudio” e “slides em PNG”. | Manter opções avançadas recolhidas. Adiar perfis demais até observar demanda. | Ida e volta dos presets. Após reiniciar, o resultado deve repetir as opções efetivas do primeiro lote. |
| O5 · Prévia de spritesheet · grande | Conferir a grade, o recorte, os quadros e os FPS antes da exportação. O caminho de ida e volta já existe. | Iniciar com grade estática reduzida. Uma prévia integral pode duplicar a carga do motor. | Amostragem, orçamento de pixels, JSON portátil e modo manual. Importar PNG e JSON em outra pasta e reproduzir 16 quadros na ordem pedida. |
| O6 · Instalação modular · grande | Evitar baixar a suíte Office e vídeo para converter só uma foto. O instalador atual passa de 1,2 GB. | Remover duplicação primeiro. Oferecer o pacote integral offline para ambientes restritos. Módulos independentes complicam atualização. | Manifesto com versões e verificação. Comparar tamanho, taxa de instalação e tempo até o primeiro resultado em duas variantes. |

## Ordem de trabalho sugerida

Os lotes agrupam dependências, sem estimativa de calendário. P0 indica risco direto aos arquivos. P1 pede ação antes de ampliar o uso. P2 permite melhoria posterior, salvo quando necessária para uma correção anterior.

### A · Preservar trabalho e proteger arquivos

1. **A1.** Separar fontes, binários obtidos por manifesto e dados descartáveis. Conferir o histórico remoto e preparar uma base recuperável com os módulos locais. Não incluir o perfil do LibreOffice nem novos exemplos com caminhos pessoais.
2. **A2.** Adicionar testes isolados que falham no código atual. Começar pelo [exemplo executado de DOCX](integridade.md), pelos dois PNGs homônimos, pelo vídeo com dimensão incompatível e pelos marcadores nos dois sentidos de spritesheet.
3. **A3.** Implementar uma área de trabalho exclusiva por tarefa, validação do conjunto e publicação com nome reservado. Eliminar a movimentação de vizinhos e o uso direto do destino final pelo FFmpeg. Em erro, preservar saídas anteriores.
4. **A4.** Migrar imagens, Office, PDF, vídeo e spritesheets em mudanças pequenas. Uma integração defeituosa deve poder ser desabilitada individualmente. Evitar reativar o caminho destrutivo ao reverter.

**Saída do lote.** Controles intactos, falhas visíveis, zero resultados antigos aceitos e dois resultados distintos em colisões. O executor de testes deve sair com erro quando uma garantia falha. Os casos de cancelamento e de limite de quadros do roteiro completo terminam no lote C.

### B · Reproduzir o app fora da máquina de desenvolvimento

Unificar a descoberta dos motores, separar o que é opcional, atualizar Electron e dependências, restringir a ponte, remover o script remoto, reduzir logs e reconstruir o pacote com uma cópia dos binários. Os testes de apresentação offline e de empacotamento podem avançar em paralelo à proteção dos arquivos.

**Saída do lote.** Checkout novo com versões e hashes registrados, Windows sem Office e FFmpeg globais, inicialização sem rede e operação de imagem disponível quando só o módulo Office está ausente. Testar também o PDF sem GM nem GS globais. Comparar bytes do novo pacote. Em regressão, retirar a candidata de distribuição e manter a última compilação validada em ambiente de teste.

### C · Fazer cada escolha chegar ao arquivo final

Criar catálogo de operações com entradas, agrupamento, opções, perdas, motor e saídas. Compartilhar regras entre seletor, arraste, IPC e fila. Migrar presets por operação, limitar quadros, acertar FPS, corrigir orientação e cores, melhorar navegação, status, cancelamento e revisão de saída.

**Saída do lote.** Aprovar A1 a A7 do [roteiro de integridade](integridade.md) e casos de cada uma das [17 operações](conversoes.md). Concluir as [cinco jornadas](jornadas.md) com o teclado, uma mistura de êxito e falha e o perfil reaberto. Manter os dois estados de configuração legíveis durante a migração. Validar com pessoas antes de declarar ganho de usabilidade.

### D · Preparar a primeira candidata de distribuição

Executar testes em Windows limpo com usuário comum. Instalar, iniciar, atualizar e desinstalar com um lote fictício preservado. Conferir assinatura, licenças, lista de componentes, hashes, documentação e tamanho. Rodar cenários de disco cheio, falta de permissão, nomes longos, Unicode, arquivo protegido, cancelamento e lote extenso.

**Saída do lote.** Identificar commit e versões dos motores no artefato. Exigir asserções e evidência de restauração, registrar limitações por formato e manter uma versão anterior comprovadamente segura para reversão. Configurar verificações de PR antes de proteger a branch principal. A primeira candidata deve ser restrita a testes se ainda faltar evidência de segurança dos dados.

## Decisões para o autor

| Escolha | Recomendação inicial | O que mudaria a decisão |
| --- | --- | --- |
| Público inicial | Pessoas que convertem arquivos locais em lote, com caminho especializado para criadores de jogos. | Observar qual jornada volta a ser usada voluntariamente e onde há maior custo de erro. |
| Colisões | Criar cópia numerada por padrão e oferecer substituição explícita após validação. | Fluxos de automação podem exigir política própria, sempre com proteção contra falhas. |
| Instalação | Primeiro pacote único sem redundância. Depois, piloto opcional de módulos. | Medidas de tamanho e uso real do Office após a redução. |
| Internet e privacidade | Conversões completas desconectadas, diagnóstico local revisável e atualizações separadas. | Exigência comprovada de ambientes corporativos ou de distribuição integral sem rede. |
| Próxima grande função | Prévia e conferência do resultado antes de OCR, nuvem ou novos formatos. | Pedidos recorrentes e testes mostrando que os fluxos atuais são confiáveis. |

## O que ainda pode mudar o diagnóstico

- A máquina de desenvolvimento tem ferramentas globais. Uma VM limpa pode revelar outras dependências. A cópia do instalador e a árvore descompactada foram verificadas separadamente.
- Os tempos de imagens servem como referência local. Ainda faltam latência da interface, memória de processos externos e custo de vídeos longos. A fila sequencial pode ser a melhor escolha quando o limite for memória.
- Os problemas de integridade foram observados com arquivos sintéticos. O estudo não mede sua frequência na vida real nem indica que dados do autor já tenham sido atingidos.
- As personas, a priorização e o posicionamento são hipóteses. A documentação dos concorrentes demonstra recursos anunciados, sem comparação de desempenho ou satisfação.
