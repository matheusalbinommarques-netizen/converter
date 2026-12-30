# Como contribuir com o Universal Converter

Para ajudar a testar, baixe a [beta experimental para Windows x64](https://github.com/matheusalbinommarques-netizen/converter/releases/tag/v1.0.0-beta.4). Ela ainda não tem assinatura digital. Verifique o SHA-256 e use cópias dos arquivos.

## Relatar um problema ou sugerir uma melhoria

1. Consulte as [issues existentes](https://github.com/matheusalbinommarques-netizen/converter/issues) e o [backlog](docs/05-backlog-priorizado.md).
2. Se encontrar um relato semelhante, acrescente os passos que reproduziram o problema na sua máquina. Caso contrário, escolha [relatar um erro ou sugerir uma melhoria](https://github.com/matheusalbinommarques-netizen/converter/issues/new/choose).
3. Os relatos e anexos são públicos. Use exemplos fictícios e remova caminhos de pastas, nomes pessoais e dados sensíveis antes de compartilhar imagens ou mensagens de erro.

## Enviar uma alteração

Use a branch [dev](https://github.com/matheusalbinommarques-netizen/converter/tree/dev) como base para o desenvolvimento. A [main](https://github.com/matheusalbinommarques-netizen/converter) apresenta a versão integrada do projeto.

- Crie um fork, abra uma branch a partir da `dev` e mantenha a mudança focada no problema descrito.
- Para executar o aplicativo, siga o [guia de desenvolvimento](README.md#ambiente-de-desenvolvimento). Para alterações no código, rode `npm test` e inclua um teste de regressão quando aplicável.
- Para mudanças na interface, rode `npm run test:ui` e mostre o resultado com capturas sem dados pessoais. Para alterações no instalador, siga o [roteiro de validação](docs/validacao-windows.md).
- Se a mudança for apenas documental, confira os textos, os links e a visualização no GitHub.
- Abra um pull request para a `dev`, explique o problema, descreva a solução e informe quais verificações realizou. Inclua o número da issue ou da tarefa do backlog quando houver.

Mantenha instaladores, motores baixados, certificados e credenciais fora do repositório. Ao adicionar dependências, confira as [condições de distribuição](docs/distribuicao.md).
