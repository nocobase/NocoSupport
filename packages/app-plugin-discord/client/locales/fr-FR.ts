import type { DiscordResource } from './en-US.js';

const frFR: DiscordResource = {
  messaging: {
    thread: 'Fils',
  },
  connection: {
    title: 'Bot Discord',
    account: 'Bot',
    description:
      'Un bot Discord : les utilisateurs le mentionnent dans un salon et échangent dans le fil qu’il ouvre.',
    servers_one: '{{count}} serveur',
    servers_many: '{{count}} de serveurs',
    servers_other: '{{count}} serveurs',
  },
  capabilities: {
    messaging:
      'Recevoir les messages qui mentionnent le bot et répondre dans leur fil.',
    notifications: 'Publier des notifications dans les salons du serveur.',
  },
  webhook: {
    title: 'Discord Webhook',
    account: 'Webhook',
    description:
      "Le webhook d'un salon Discord : les notifications sont publiées dans ce salon.",
    url: 'URL du webhook',
    setup: {
      open: 'Dans Discord, ouvrez Modifier le salon › Intégrations › Webhooks.',
      create: "Choisissez Nouveau webhook, puis Copier l'URL du webhook.",
      save: "Collez-la ici et enregistrez ; l'enregistrement la vérifie auprès de Discord.",
    },
  },
  setup: {
    create: "Créez une application dans le portail développeur de Discord ; sur sa page Bot, choisissez Reset Token et copiez le jeton.",
    portal: "portail développeur de Discord",
    intent: "Sur la même page, activez Message Content Intent ; sinon, le bot ne peut pas lire les messages.",
    save: "Saisissez le jeton ci-dessous et enregistrez ; l'enregistrement le vérifie auprès de Discord.",
    invite: "Ajoutez le bot à un serveur avec le lien d'invitation ci-dessous.",
    notifications: "Si le bot est déjà sur le serveur, autorisez-le à envoyer des messages et à intégrer des liens dans les salons où il publie les notifications.",
  },
  form: {
    botToken: 'Jeton du bot',
    botTokenHint: 'Conservé chiffré ; il n’est plus jamais affiché.',
    staffRoles: 'Rôles des membres internes',
    staffRolesHint: "ID de rôles, séparés par des virgules. Une personne ayant l'un de ces rôles compte comme membre interne ; laissé vide, tout le monde compte comme externe. Pour copier l'ID d'un rôle, activez le mode développeur dans les paramètres de Discord, puis faites un clic droit sur le rôle.",
    staffRolesInvalid: 'Un identifiant de rôle compte 17 à 20 chiffres',
    servers: 'Serveurs',
    serversNone:
      'Le bot n’est encore sur aucun serveur. Ajoutez-le avec le lien d’invitation ci-dessous.',
    serversHint:
      'Mis à jour à l’enregistrement ou au test de la connexion. Ajoutez le bot à un serveur avec le lien d’invitation ; les autorisations nécessaires sont déjà cochées.',
    invite: 'Lien d’invitation',
    inviteHint:
      'Ajoutez le bot à un serveur avec ce lien ; les autorisations nécessaires sont déjà cochées. Le bot peut rejoindre plusieurs serveurs.',
  },
};

export default frFR;
