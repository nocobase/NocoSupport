import type { SlackResource } from './en-US.js';

const ptBR: SlackResource = {
  messaging: {
    thread: 'Threads',
  },
  connection: {
    title: 'Slack',
    account: 'Bot',
    description:
      'Um app do Slack em Socket Mode: os usuários mencionam o bot em um canal e conversam na thread da mensagem.',
  },
  capabilities: {
    messaging:
      'Receber as mensagens que mencionam o bot e responder na thread delas.',
  },
  setup: {
    create: 'Crie um app a partir de um manifesto, colando este:',
    apps: 'apps do Slack',
    appToken:
      'Em Basic Information, gere um token de nível de app com o escopo connections:write (começa com xapp-).',
    install:
      'Instale o app no workspace e copie o Bot User OAuth Token (começa com xoxb-).',
    save: 'Informe os dois tokens aqui e salve; ao salvar, eles são verificados com o Slack.',
    invite: 'Convide o bot para cada canal onde ele deve atuar.',
  },
  form: {
    botToken: 'Token do bot',
    botTokenHint:
      'O Bot User OAuth Token, xoxb-. Guardado criptografado; não é mostrado de novo.',
    appToken: 'Token de nível de app',
    appTokenHint:
      'Com connections:write, xapp-. Guardado criptografado; não é mostrado de novo.',
    channels: 'Canais',
    channelsNone:
      'Ainda não está em nenhum canal. Convide o bot digitando /invite e o nome dele em um canal e salve ou teste a conexão.',
    channelsHint:
      'Atualizado ao salvar ou testar a conexão. Convide o bot para um canal digitando /invite e o nome dele.',
  },
};

export default ptBR;
