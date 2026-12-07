import type { GithubResource } from './en-US.js';

const ptBR: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'Uma conta do GitHub conectada por meio de um token e os repositórios que ela alcança.',
    repositories_one: '{{count}} repositório',
    repositories_many: '{{count}} de repositórios',
    repositories_other: '{{count}} repositórios',
  },
  capabilities: {
    issues:
      'Acompanhar issues e seus comentários, e abrir novas em um repositório.',
    pullRequests: 'Acompanhar pull requests e seus comentários.',
    code: 'Ler código, arquivos, commits e releases dos repositórios, por exemplo para agentes.',
  },
  setup: {
    token:
      'Nas {{page}}, crie para os repositórios necessários um token de acesso pessoal refinado com {{permissions}} e informe-o abaixo em Token.',
    tokensPage: 'Configurações de tokens do GitHub',
    webhook:
      'Opcional: em Settings › Webhooks de cada repositório, adicione um webhook para o endereço desta aplicação seguido de {{endpoint}}, com tipo de conteúdo application/json e o segredo gerado abaixo em Segredo do webhook; escolha “Let me select individual events” e marque {{events}}.',
    endpointLater: 'o endereço exibido após salvar',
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
      'Com ele, as mudanças e comentários em issues e pull requests chegam em segundos; sem ele, as vinculadas são lidas de novo a cada poucos minutos.',
    token: 'Token',
    webhookSecret: 'Segredo do webhook',
    repositories: 'Repositórios',
    repositoriesNone:
      'O token ainda não alcança nenhum repositório. Escolha repositórios nas configurações do token e salve ou teste a conexão.',
    repositoriesHint:
      'Os repositórios que o token alcança, no máximo 100; atualizados ao salvar ou testar a conexão.',
  },
};

export default ptBR;
