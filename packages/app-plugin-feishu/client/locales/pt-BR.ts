import type { FeishuResource } from './en-US.js';

const ptBR: FeishuResource = {
  connection: {
    title: 'Lark / Feishu',
    account: 'Bot',
    description:
      'O bot de um app do Feishu ou Lark: os usuários o mencionam em um grupo, ou abrem um tópico em um grupo de tópicos, e conversam na thread.',
    groups_one: '{{count}} grupo',
    groups_many: '{{count}} de grupos',
    groups_other: '{{count}} grupos',
  },
  capabilities: {
    messaging:
      'Receber as mensagens de grupo que mencionam o bot e responder na thread delas.',
    notifications:
      'Publicar cartões de notificação nos grupos em que o bot está.',
  },
  setup: {
    create:
      'Crie um app personalizado no console de desenvolvedores e adicione o recurso de bot:',
    console: 'console de desenvolvedores',
    permissions:
      'Em Permissões, adicione im:message.group_at_msg:readonly, im:message:send_as_bot, im:chat:readonly, im:message.group_msg, im:resource e im:message:readonly.',
    credentials:
      'Em Credenciais e informações básicas, copie o App ID e o App Secret.',
    events:
      'Em Eventos e callbacks, receba os eventos por conexão persistente e adicione im.message.receive_v1, im.chat.member.bot.added_v1, im.chat.member.bot.deleted_v1, im.chat.disbanded_v1 e im.chat.updated_v1; depois publique uma versão.',
    save: 'Informe aqui o App ID e o App Secret e salve; ao salvar, eles são verificados com o Feishu.',
  },
  form: {
    domain: 'Edição',
    domains: {
      feishu: 'Feishu',
      lark: 'Lark (internacional)',
    },
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretHint: 'Guardado criptografado; nunca é mostrado de novo.',
    longConnectionHint:
      'Os eventos chegam por uma conexão persistente aberta por este servidor, então não é preciso um endereço público.',
    groups: 'Grupos',
    groupsNone:
      'Ainda não está em nenhum grupo. Adicione o bot nas configurações do grupo, em Bots, e salve ou teste a conexão.',
    groupsHint:
      'Atualizado ao salvar ou testar a conexão. Adicione o bot a um grupo nas configurações dele, em Bots.',
  },
};

export default ptBR;
