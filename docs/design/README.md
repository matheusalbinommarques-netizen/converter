# Universal Converter em uso

[Pesquisa comparativa](referencias.md) · [Desempenho e instalação](desempenho.md) · [Projeto](../../README.md)

![Tema claro](claro.png)

A nova interface mantém o nome Universal Converter. O ícone de duas setas também identifica a ação principal. O violeta sinaliza seleção e ações, o verde indica conclusão e o vermelho acompanha falhas. Ícones e textos distinguem os estados mesmo quando a cor passa despercebida.

O [símbolo vetorial](../../logo/converter.svg), o [ícone do Windows](../../logo/converter.ico), a [ilustração de arquivos](../../ui/assets/files.svg), a [fonte Inter](../../ui/assets/Inter-LICENSE.txt) e os [ícones Lucide](../../ui/assets/Lucide-LICENSE.txt) acompanham o aplicativo. A janela não precisa baixar estilos, fontes ou scripts.

## Seleção e ajustes

O fluxo começa pelos arquivos ou pela ferramenta. Se você ainda não escolheu uma operação, a seleção sugere uma compatível. Os quatro atalhos abrem o seletor com ajustes prontos para converter imagens em WebP, extrair MP3, reunir imagens em PDF ou criar GIFs. A [busca](catalogo.png) aceita nomes, ações e extensões.

![Três imagens selecionadas, com prévias e controles de ordem](lote.png)

O botão muda de acordo com o resultado. As três imagens acima geram três arquivos WebP. Em **Imagens para PDF**, elas passam a formar três páginas de um documento, na ordem escolhida. O valor à direita do resumo corresponde ao tamanho das entradas.

## Comparação antes de salvar

![Imagem original e versão em WebP com divisor móvel](comparacao.png)

A ação **Comparar** usa o mesmo conversor e os mesmos ajustes da exportação. A divisão central se move com o mouse ou com as setas do teclado. Os tamanhos vêm dos arquivos reais. As imagens na tela são redimensionadas para caber na janela. A prévia cria uma cópia temporária e a remove ao concluir o cálculo. Para trocar os parâmetros, volte aos ajustes e compare novamente.

Essa função atende imagens estáticas de até 24 megapixels. A restrição limita o custo da prévia e não altera a conversão comum. Para WebP animado, mantenha WebP se quiser preservar os quadros. PNG e JPG exportam o primeiro quadro.

## Controle da fila

![Tarefas concluídas e uma imagem de teste inválida](atividade.png)

- **Pausar fila** deixa a conversão em andamento terminar e segura as próximas. Você pode pausar antes de preparar vários lotes e retomá-los juntos. O cancelamento individual vale para tarefas pendentes.
- **Mostrar na pasta** localiza o resultado. Em conversões com múltiplas saídas, **Ver saídas** abre a lista de arquivos gerados. Cada tarefa registra tempo e, quando disponível, tamanho total.
- **Tentar novamente** reaplica os parâmetros à entrada original. Para corrigir os parâmetros, faça outra seleção no conversor. O diagnóstico técnico fica nos detalhes.
- **Limpar finalizadas** remove os registros da sessão. Os arquivos continuam no disco. Se você escolher **Fechar ao terminar**, o aplicativo retoma a fila pausada e espera sua conclusão.

## Aparência e teclado

Em **Preferências**, escolha o [tema escuro](escuro.png), recolha o menu ou desligue a memória de ajustes. A navegação se compacta automaticamente em janelas estreitas. A [janela de 820 × 600](compacto.png) mantém o destino e o botão de conversão acessíveis. Os campos adicionais de operações com muitos parâmetros têm rolagem própria.

| Ação | Atalho |
| --- | --- |
| Selecionar arquivos | Ctrl + O |
| Buscar uma conversão | Ctrl + K |
| Confirmar a conversão | Ctrl + Enter |
| Abrir o conversor | Ctrl + 1 |
| Ver atividade | Ctrl + 2 |
| Abrir ajuda | F1 |
| Fechar uma caixa de diálogo | Esc |

As capturas são da interface no Electron com dados sintéticos. Para reproduzir a verificação, use `npm run test:ui` ou `npm run test:ui -- --bundle` depois da compilação. O teste imprime o caminho do perfil temporário. A [comparação das referências](referencias.md) distingue sugestões de pesquisa e comportamentos implementados.
