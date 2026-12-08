import type { JiraResource } from './en-US.js';

const ptBR: JiraResource = {
  connection: {
    title: 'Jira',
    description:
      'Itens de trabalho do Jira Cloud que os registros podem acompanhar: o resumo, a descrição e o status de cada um são lidos do Jira.',
  },
  purposes: {
    issues: 'Itens de trabalho',
  },
  capabilities: {
    issues: 'Acompanhar itens de trabalho e abrir novos em um projeto.',
  },
  setup: {
    token:
      'Entre no Atlassian com a conta em nome da qual a conexão atua e crie um token de API:',
    tokensPage: 'Tokens de API do Atlassian',
    webhook:
      'No Jira, em Settings › System › WebHooks, crie um webhook para o endereço desta aplicação seguido de {{endpoint}}, com o segredo gerado abaixo em Segredo do webhook.',
    events:
      'Marque os eventos de Issue created, updated e deleted. O webhook é opcional: sem ele, os itens de trabalho são lidos novamente a cada poucos minutos.',
    endpointLater: 'o endereço exibido após salvar',
    save: 'Informe aqui seu site do Jira Cloud (como acme.atlassian.net), o e-mail da conta, o token e o mesmo segredo e salve; Testar entra no Jira.',
  },
  form: {
    webhook:
      'Com ele, as mudanças nos itens de trabalho chegam em segundos; sem ele, os vinculados são lidos de novo a cada poucos minutos.',
    site: 'Site',
    email: 'E-mail da conta',
    token: 'Token de API',
    webhookSecret: 'Segredo do webhook',
  },
};

export default ptBR;
