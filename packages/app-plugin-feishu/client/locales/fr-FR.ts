import type { FeishuResource } from './en-US.js';

const frFR: FeishuResource = {
  connection: {
    title: 'Lark / Feishu',
    account: 'Bot',
    description:
      'Le bot d’une app Feishu ou Lark : les utilisateurs le mentionnent dans un groupe, ou ouvrent un sujet dans un groupe à sujets, et échangent dans le fil.',
    groups_one: '{{count}} groupe',
    groups_many: '{{count}} de groupes',
    groups_other: '{{count}} groupes',
  },
  capabilities: {
    messaging:
      'Recevoir les messages de groupe qui mentionnent le bot et répondre dans leur fil.',
    notifications:
      'Publier des cartes de notification dans les groupes où se trouve le bot.',
  },
  setup: {
    create:
      'Créez une app personnalisée dans la console développeur et ajoutez-lui un bot :',
    console: 'console développeur',
    permissions:
      'Dans Autorisations, ajoutez im:message.group_at_msg:readonly, im:message:send_as_bot, im:chat:readonly, im:message.group_msg, im:resource et im:message:readonly.',
    credentials:
      'Dans Identifiants et informations de base, copiez l’App ID et l’App Secret.',
    events:
      'Dans Événements et rappels, recevez les événements par connexion persistante et ajoutez im.message.receive_v1, im.chat.member.bot.added_v1, im.chat.member.bot.deleted_v1, im.chat.disbanded_v1 et im.chat.updated_v1, puis publiez une version.',
    save: 'Saisissez ici l’App ID et l’App Secret et enregistrez ; l’enregistrement les vérifie auprès de Feishu.',
  },
  form: {
    domain: 'Édition',
    domains: {
      feishu: 'Feishu',
      lark: 'Lark (international)',
    },
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretHint: 'Conservé chiffré ; il n’est plus jamais affiché.',
    longConnectionHint:
      'Les événements arrivent par une connexion persistante ouverte par ce serveur : aucune adresse publique n’est nécessaire.',
    groups: 'Groupes',
    groupsNone:
      'Dans aucun groupe pour l’instant. Ajoutez le bot dans les paramètres du groupe, sous Bots, puis enregistrez ou testez la connexion.',
    groupsHint:
      'Mis à jour à l’enregistrement ou au test de la connexion. Ajoutez le bot à un groupe dans ses paramètres, sous Bots.',
  },
};

export default frFR;
