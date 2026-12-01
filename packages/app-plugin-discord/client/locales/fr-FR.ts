import type { DiscordResource } from './en-US.js';

const frFR: DiscordResource = {
  connection: {
    title: 'Discord',
    description:
      'Un bot Discord : les clients le mentionnent dans un salon et échangent dans le fil qu’il ouvre.',
  },
  setup: {
    create: 'Créez une application dans le portail développeur de Discord :',
    portal: 'portail développeur de Discord',
    token: 'Sur sa page Bot, choisissez Reset Token et copiez le jeton du bot.',
    intent:
      'Sur la même page, activez Message Content Intent dans Privileged Gateway Intents ; sinon, le bot ne lit pas le texte des messages.',
    save: 'Saisissez le jeton ici et enregistrez ; Tester le vérifie auprès de Discord.',
    invite:
      'Une fois enregistré et testé, ouvrez le lien d’invitation ci-dessous pour ajouter le bot à un serveur.',
  },
  form: {
    botToken: 'Jeton du bot',
    botTokenHint: 'Conservé chiffré ; il n’est plus jamais affiché.',
    staffRoles: 'Rôles de vos collègues',
    staffRolesHint:
      'Identifiants de rôles séparés par des virgules. Une personne ayant l’un de ces rôles compte parmi vos équipes ; vide, tout le monde compte comme client. Pour copier un identifiant, activez le mode développeur dans Discord et faites un clic droit sur le rôle.',
    staffRolesInvalid: 'Un identifiant de rôle compte 17 à 20 chiffres',
    invite: 'Lien d’invitation',
    inviteHint:
      'Ajoute le bot à un serveur avec les autorisations nécessaires. Le bot peut être dans autant de serveurs que vous voulez.',
  },
};

export default frFR;
