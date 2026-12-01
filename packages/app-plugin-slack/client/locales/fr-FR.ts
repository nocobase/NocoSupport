import type { SlackResource } from './en-US.js';

const frFR: SlackResource = {
  connection: {
    title: 'Slack',
    description:
      'Une app Slack en Socket Mode : les clients mentionnent le bot dans un canal et échangent dans le fil de leur message.',
  },
  setup: {
    create: 'Créez une app à partir d’un manifeste, en collant celui-ci :',
    apps: 'apps Slack',
    appToken:
      'Dans Basic Information, générez un jeton de niveau app avec la portée connections:write (il commence par xapp-).',
    install:
      'Installez l’app dans votre espace de travail et copiez le Bot User OAuth Token (il commence par xoxb-).',
    save: 'Saisissez les deux jetons ici et enregistrez ; Tester les vérifie auprès de Slack.',
    invite:
      'Invitez le bot dans chaque canal où les clients doivent vous joindre.',
  },
  form: {
    botToken: 'Jeton du bot',
    botTokenHint:
      'Le Bot User OAuth Token, xoxb-. Conservé chiffré ; il n’est plus affiché.',
    appToken: 'Jeton de niveau app',
    appTokenHint:
      'Avec connections:write, xapp-. Conservé chiffré ; il n’est plus affiché.',
    workspace: 'Espace de travail : {{name}}',
  },
};

export default frFR;
