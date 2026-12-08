import type { DiscordResource } from './en-US.js';

const ptBR: DiscordResource = {
  messaging: {
    thread: 'Tópicos',
  },
  connection: {
    title: 'Discord',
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
  setup: {
    create:
      'Crie um aplicativo no portal de desenvolvedores do Discord; na página Bot, escolha Reset Token e copie o token.',
    portal: 'portal de desenvolvedores do Discord',
    intent:
      'Na mesma página, ative Message Content Intent; sem isso, o bot não consegue ler as mensagens.',
    roles:
      'Opcional: ative o Modo Desenvolvedor nas configurações do Discord, clique com o botão direito em um cargo para copiar o ID e informe-o abaixo, separados por vírgulas; quem tiver um desses cargos conta como membro interno.',
    save: 'Informe o token abaixo e salve; ao salvar, ele é verificado com o Discord.',
    invite:
      'Adicione o bot a um ou mais servidores com o link de convite abaixo; as permissões necessárias já vêm marcadas.',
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
    invite: 'Link de convite',
  },
};

export default ptBR;
