import type { SlackResource } from './en-US.js';

const frFR: SlackResource = {
  messaging: {
    thread: 'Fils',
  },
  connection: {
    title: 'Slack',
    account: 'Bot',
    description:
      'Une app Slack en Socket Mode : les utilisateurs mentionnent le bot dans un canal et échangent dans le fil de leur message.',
  },
  capabilities: {
    messaging:
      'Recevoir les messages qui mentionnent le bot et répondre dans leur fil.',
  },
  setup: {
    create: 'Créez une app à partir d’un manifeste, en collant celui-ci :',
    apps: 'apps Slack',
    appToken:
      'Dans Basic Information, générez un jeton de niveau app avec la portée connections:write (il commence par xapp-).',
    install:
      'Installez l’app dans votre espace de travail et copiez le Bot User OAuth Token (il commence par xoxb-).',
    save: 'Saisissez les deux jetons ici et enregistrez ; l’enregistrement les vérifie auprès de Slack.',
    invite: 'Invitez le bot dans chaque canal où il doit intervenir.',
  },
  form: {
    botToken: 'Jeton du bot',
    botTokenHint:
      'Le Bot User OAuth Token, xoxb-. Conservé chiffré ; il n’est plus affiché.',
    appToken: 'Jeton de niveau app',
    appTokenHint:
      'Avec connections:write, xapp-. Conservé chiffré ; il n’est plus affiché.',
    channels: 'Canaux',
    channelsNone:
      'Dans aucun canal pour l’instant. Invitez le bot en tapant /invite suivi de son nom dans un canal, puis enregistrez ou testez la connexion.',
    channelsHint:
      'Mis à jour à l’enregistrement ou au test de la connexion. Invitez le bot dans un canal en y tapant /invite suivi de son nom.',
  },
};

export default frFR;
