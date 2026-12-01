import type { SlackResource } from './en-US.js';

const ptBR: SlackResource = {
  connection: {
    title: 'Slack',
    description:
      'Um app do Slack em Socket Mode: os clientes mencionam o bot em um canal e conversam na thread da mensagem.',
  },
  setup: {
    create: 'Crie um app a partir de um manifesto, colando este:',
    apps: 'apps do Slack',
    appToken:
      'Em Basic Information, gere um token de nível de app com o escopo connections:write (começa com xapp-).',
    install:
      'Instale o app no workspace e copie o Bot User OAuth Token (começa com xoxb-).',
    save: 'Informe os dois tokens aqui e salve; Testar os verifica com o Slack.',
    invite:
      'Convide o bot para cada canal onde os clientes devem falar com você.',
  },
  form: {
    botToken: 'Token do bot',
    botTokenHint:
      'O Bot User OAuth Token, xoxb-. Guardado criptografado; não é mostrado de novo.',
    appToken: 'Token de nível de app',
    appTokenHint:
      'Com connections:write, xapp-. Guardado criptografado; não é mostrado de novo.',
    workspace: 'Workspace: {{name}}',
  },
};

export default ptBR;
