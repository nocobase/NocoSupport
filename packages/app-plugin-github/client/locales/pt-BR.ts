import type { GithubResource } from './en-US.js';

const ptBR: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'O acesso de uma conta do GitHub por meio de um token: os registros podem acompanhar suas issues e pull requests, e a aplicação pode ler o código, as versões e os arquivos dos seus repositórios.',
  },
  capabilities: {
    issues:
      'Acompanhar issues e seus comentários, e abrir novas em um repositório.',
    pullRequests: 'Acompanhar pull requests e seus comentários.',
    code: 'Ler código, arquivos, commits e releases dos repositórios, por exemplo para agentes.',
  },
  setup: {
    token:
      'Crie para os repositórios necessários um token de acesso pessoal refinado com {{permissions}}:',
    tokensPage: 'Configurações de tokens do GitHub',
    webhook:
      'Em Settings › Webhooks de cada repositório, adicione um webhook para o endereço desta aplicação seguido de {{endpoint}}, com tipo de conteúdo application/json e o segredo gerado abaixo em Segredo do webhook.',
    events:
      'Escolha “Let me select individual events” e marque {{events}}. O webhook é opcional: sem ele, os vinculados são lidos novamente a cada poucos minutos.',
    endpointLater: 'o endereço exibido após salvar',
    save: 'Informe aqui o token e o mesmo segredo e salve; ao salvar, o token é verificado com o GitHub.',
    saveToken:
      'Informe o token aqui e salve; ao salvar, o token e o que cada função precisa são verificados no GitHub.',
    permissions: {
      issues: 'Issues de leitura e escrita',
      pullRequests: 'Pull requests somente leitura',
      code: 'Contents somente leitura',
      metadata: 'Metadata somente leitura',
    },
    permissionsSeparator: ', ',
  },
  form: {
    webhook:
      'Com ele, as mudanças em issues e pull requests chegam em segundos; sem ele, as vinculadas são lidas de novo a cada poucos minutos.',
    token: 'Token',
    tokenHint: 'Guardado criptografado; nunca é exibido novamente.',
    webhookSecret: 'Segredo do webhook',
    webhookSecretHint:
      'O segredo com que o GitHub assina cada entrega, igual nos dois lugares: gere-o aqui e copie-o para o GitHub.',
    repositories: 'Repositórios',
    repositoriesNone:
      'O token ainda não alcança nenhum repositório. Escolha repositórios nas configurações do token e salve ou teste a conexão.',
    repositoriesHint:
      'Os repositórios que o token alcança, no máximo 100; atualizados ao salvar ou testar a conexão.',
  },
};

export default ptBR;
