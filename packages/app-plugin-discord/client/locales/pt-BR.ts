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
  },
  setup: {
    create: 'Crie um aplicativo no portal de desenvolvedores do Discord:',
    portal: 'portal de desenvolvedores do Discord',
    token: 'Na página Bot, escolha Reset Token e copie o token do bot.',
    intent:
      'Na mesma página, ative Message Content Intent em Privileged Gateway Intents; sem isso, o bot não lê o texto das mensagens.',
    save: 'Informe o token aqui e salve; ao salvar, ele é verificado com o Discord.',
    invite:
      'Quando a verificação passar, use o link de convite abaixo para adicionar o bot a um servidor.',
    roleId:
      'Para os cargos de membros internos, ative o Modo Desenvolvedor nas configurações do Discord e clique com o botão direito em um cargo para copiar o ID.',
  },
  form: {
    botToken: 'Token do bot',
    botTokenHint: 'Guardado criptografado; não é exibido novamente.',
    staffRoles: 'Cargos de membros internos',
    staffRolesHint:
      'IDs de cargos, separados por vírgulas. Quem tiver um desses cargos conta como membro interno; se ficar vazio, todos contam como externos.',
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
