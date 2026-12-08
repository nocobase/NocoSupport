import type { DiscordResource } from './en-US.js';

const ptBR: DiscordResource = {
  messaging: {
    thread: 'Tópicos',
  },
  connection: {
    title: 'Bot do Discord',
    account: 'Bot',
    description:
      'Um bot do Discord: os usuários o mencionam em um canal e conversam na thread que ele abre.',
    servers_one: '{{count}} servidor',
    servers_many: '{{count}} de servidores',
    servers_other: '{{count}} servidores',
  },
  capabilities: {
    messaging:
      'Receber as mensagens que mencionam o bot e responder na thread delas.',
    notifications: 'Publicar notificações nos canais do servidor.',
  },
  webhook: {
    title: 'Discord Webhook',
    account: 'Webhook',
    description:
      'O webhook de um canal do Discord: as notificações são publicadas nesse canal.',
    capability: 'Publicar notificações no canal do webhook.',
    url: 'URL do webhook',
    setup: {
      open: 'No Discord, abra Editar canal › Integrações › Webhooks do canal.',
      create: 'Escolha Novo webhook e depois Copiar URL do webhook.',
      save: 'Cole aqui e salve; ao salvar, ela é verificada com o Discord.',
    },
  },
  setup: {
    create:
      'Crie um aplicativo no portal de desenvolvedores do Discord; na página Bot, escolha Reset Token e copie o token.',
    portal: 'portal de desenvolvedores do Discord',
    intent:
      'Na mesma página, ative Message Content Intent; sem isso, o bot não consegue ler as mensagens.',
    roles:
      'Opcional: ative o Modo Desenvolvedor nas configurações do Discord, clique com o botão direito em um cargo para copiar o ID e informe-o abaixo, separados por vírgulas; quem tiver um desses cargos conta como membro interno.',
    save: 'Informe o token abaixo e salve; ao salvar, ele é verificado com o Discord.',
    invite: 'Adicione o bot a um servidor com o link de convite abaixo.',
    notifications:
      'Se o bot já estiver no servidor, permita que ele envie mensagens e insira links nos canais em que publica as notificações.',
  },
  form: {
    botToken: 'Token do bot',
    staffRoles: 'IDs de cargos de membros internos',
    staffRolesInvalid: 'Um ID de cargo tem de 17 a 20 dígitos',
    servers: 'Servidores',
    serversNone:
      'Ainda não está em nenhum servidor. Adicione o bot com o link de convite abaixo.',
    serversHint:
      'Atualizado ao salvar ou testar a conexão. Adicione o bot a um servidor com o link de convite; as permissões necessárias já vêm marcadas.',
    invite: 'Link de convite',
    inviteHint:
      'Adicione o bot a um servidor com este link; as permissões necessárias já vêm marcadas. O bot pode estar em vários servidores.',
  },
};

export default ptBR;
