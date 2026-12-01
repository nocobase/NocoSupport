import type { DiscordResource } from './en-US.js';

const ptBR: DiscordResource = {
  connection: {
    title: 'Discord',
    description:
      'Um bot do Discord: os clientes o mencionam em um canal e conversam na thread que ele abre.',
  },
  setup: {
    create: 'Crie um aplicativo no portal de desenvolvedores do Discord:',
    portal: 'portal de desenvolvedores do Discord',
    token: 'Na página Bot, escolha Reset Token e copie o token do bot.',
    intent:
      'Na mesma página, ative Message Content Intent em Privileged Gateway Intents; sem isso, o bot não lê o texto das mensagens.',
    save: 'Informe o token aqui e salve; Testar o confere com o Discord.',
    invite:
      'Depois de salvar e testar, abra o link de convite abaixo para adicionar o bot a um servidor.',
  },
  form: {
    botToken: 'Token do bot',
    botTokenHint: 'Guardado criptografado; não é exibido novamente.',
    staffRoles: 'Cargos dos seus colegas',
    staffRolesHint:
      'IDs de cargos separados por vírgulas. Quem tem um desses cargos conta como alguém da sua equipe; vazio, todos contam como cliente. Para copiar um ID, ative o Modo Desenvolvedor no Discord e clique com o botão direito no cargo.',
    staffRolesInvalid: 'Um ID de cargo tem de 17 a 20 dígitos',
    invite: 'Link de convite',
    inviteHint:
      'Adiciona o bot a um servidor com as permissões necessárias. O bot pode estar em quantos servidores quiser.',
  },
};

export default ptBR;
