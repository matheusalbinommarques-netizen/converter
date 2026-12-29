# Code signing policy

O Universal Converter é gratuito, com código próprio sob ISC. **Ainda não existe uma versão assinada por um editor de confiança pública.** Não instale certificados fornecidos com uma beta nem desative as proteções do Windows.

## Escolha para o Windows

A [SignPath Foundation](https://signpath.org/terms) oferece assinatura Authenticode gratuita a projetos open source aprovados. O editor exibido seria **SignPath Foundation**. A aprovação depende da análise do projeto e de sua reputação. A assinatura não garante que o SmartScreen deixará de exibir avisos. A [Microsoft explica as alternativas](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options), incluindo assinatura pela Store para MSIX. Essa opção exigiria adaptar o aplicativo, que hoje extrai componentes na pasta de instalação. Enviar o instalador EXE à Store ainda exige assinatura prévia.

## Responsabilidades e privacidade

O proprietário do [repositório](https://github.com/matheusalbinommarques-netizen/converter), [@matheusalbinommarques-netizen](https://github.com/matheusalbinommarques-netizen), é o responsável previsto pela manutenção, revisão de contribuições externas e aprovação de cada solicitação de assinatura. Antes da adesão, confirme os responsáveis e a autenticação multifator no GitHub e na SignPath para todos os participantes. A revisão inclui dependências, scripts e workflows. Cada aprovação deve conferir o commit, a versão e o arquivo solicitado.

As conversões usam arquivos locais. Na primeira configuração, o usuário pode escolher uma pasta offline ou solicitar [downloads dos fornecedores](distribuicao.md). A consulta ao GitHub para atualizações ocorre por solicitação ou quando o usuário ativa a opção automática. As conexões expõem dados de rede como endereço IP aos respectivos serviços. O conversor não envia os arquivos selecionados para conversão. Consulte os avisos de privacidade do [GitHub](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement), do [npm](https://docs.npmjs.com/policies/privacy) e da [The Document Foundation](https://www.documentfoundation.org/privacy/). O serviço de assinatura recebe artefatos de compilação, separados dos dados dos usuários.

## Antes de solicitar o serviço

1. Disponibilize o código e as instruções da edição pública na revisão que será avaliada. A Fundação exige uma versão já lançada no formato solicitado. A beta 1 foi recolhida e a beta 4 local ainda não é uma release pública. Mantenha a beta 1 em rascunho. Se for publicada uma beta de avaliação, identifique claramente a ausência de assinatura e siga a [revisão de distribuição](distribuicao.md).
2. Reúna os links da licença, dos testes no Windows, de uma release elegível e de referências externas verificáveis sobre o uso do projeto. Confirme com a Fundação a elegibilidade do executável Electron personalizado e do NSIS. Os motores e as DLLs de terceiros ficam fora das solicitações.
3. O responsável deve aceitar as condições e preencher a [solicitação da SignPath Foundation](https://signpath.org/apply). A integração preparada aqui não implica aprovação. Só após a aprovação, publique a atribuição exigida nos [termos](https://signpath.org/terms) e inclua o link **Code signing policy** na página de cada release.

## Configuração após aprovação

Use a [integração oficial com GitHub Actions](https://docs.signpath.io/trusted-build-systems/github) e restrinja a origem ao repositório, à branch protegida `main` e ao [workflow manual](../.github/workflows/assinatura.yml). Configure aprovação humana na política de assinatura. Valide no serviço os modelos de [aplicativo](../.github/signpath/app.xml) e [instalador](../.github/signpath/setup.xml). Cada ZIP deve conter somente o EXE esperado. O parâmetro obrigatório `version` vem do package.json. Confira as [restrições de metadados](https://docs.signpath.io/artifact-configuration/examples).

Crie o ambiente protegido `assinatura` no GitHub, restrito à `main`, com aprovação de implantação. Configure os seguintes valores.

| Categoria | Nome | Valor |
| --- | --- | --- |
| Segredo do ambiente | `SIGNPATH_API_TOKEN` | Token de submissão, sem permissão de aprovar |
| Variáveis do ambiente | `SIGNPATH_ORGANIZATION_ID`, `SIGNPATH_PROJECT_SLUG`, `SIGNPATH_POLICY_SLUG` | Identificadores fornecidos no painel |
| Variáveis do ambiente | `SIGNPATH_APP_CONFIG`, `SIGNPATH_SETUP_CONFIG` | Identificadores das duas configurações de artefato |
| Variável do ambiente | `UC_PUBLISHER_THUMBPRINT` | Impressão digital do certificado de assinatura, 40 caracteres hexadecimais sem espaços, confirmada com o provedor |
| Variável do repositório | `SIGNPATH_ENABLED` | Defina como `true` somente depois das configurações anteriores |

Execute **Assinatura do Windows** em Actions sobre a `main`. O workflow testa o código e solicita a assinatura do aplicativo. Após aprovação, valida a identidade, a versão e o carimbo de tempo antes de montar o NSIS. Uma segunda solicitação assina o instalador. O fluxo compara a cópia interna, recalcula SHA-512 e SHA-256 e testa o pacote. A saída `instalador-assinado-verificado` contém o instalador, `latest.yml` e `SHA256SUMS.txt`. A publicação é manual. Nunca use os artefatos intermediários como release nem publique um manifesto beta como atualização estável.

Uma troca de certificado exige nova conferência do identificador e do atualizador. A atualização automática exige o mesmo certificado na versão instalada e na candidata. Retome a UC-40 somente após testar duas versões com confiança pública.

## Ensaio gratuito em Windows x64

Após `npm ci`, execute `npm run test:signing` e `npm run verify:public -- --test-signing`. A preparação usa Git e internet. A chave RSA de teste dura somente a execução do script. O Windows não recebe nova raiz de confiança. O SignTool envia o resumo da assinatura ao [serviço de carimbo RFC 3161 da DigiCert](https://knowledge.digicert.com/solution/troubleshooting-timestamping-problems). A verificação de produção deve recusar o certificado de teste. Mantenha a pasta `dist/assinatura-teste` apenas para validação local.

Veja o [registro do ensaio e as etapas de validação](validacao-windows.md#ensaio-de-assinatura-da-beta-4).
