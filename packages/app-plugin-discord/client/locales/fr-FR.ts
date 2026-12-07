import type { DiscordResource } from './en-US.js';

const frFR: DiscordResource = {
  messaging: {
    thread: 'Fils',
  },
  connection: {
    title: 'Discord',
    account: 'Bot',
    description:
      'Un bot Discord : les utilisateurs le mentionnent dans un salon et échangent dans le fil qu’il ouvre.',
  },
  setup: {
    create: 'Créez une application dans le portail développeur de Discord :',
    portal: 'portail développeur de Discord',
    token: 'Sur sa page Bot, choisissez Reset Token et copiez le jeton du bot.',
    intent:
      'Sur la même page, activez Message Content Intent dans Privileged Gateway Intents ; sinon, le bot ne lit pas le texte des messages.',
    save: "Saisissez le jeton ici et enregistrez ; l'enregistrement le vérifie auprès de Discord.",
    invite:
      "Une fois la vérification réussie, utilisez le lien d'invitation ci-dessous pour ajouter le bot à un serveur.",
    roleId:
      'Pour les rôles des membres internes, activez le mode développeur dans les paramètres de Discord, puis faites un clic droit sur un rôle pour copier son ID.',
  },
  form: {
    botToken: 'Jeton du bot',
    botTokenHint: 'Conservé chiffré ; il n’est plus jamais affiché.',
    staffRoles: 'Rôles des membres internes',
    staffRolesHint:
      "ID de rôles, séparés par des virgules. Une personne ayant l'un de ces rôles compte comme membre interne ; laissé vide, tout le monde compte comme externe.",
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
