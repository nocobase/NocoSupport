import type { StudioResource } from './en-US.js';

const frFR: StudioResource = {
  connection: {
    title: 'NocoBase Studio',
    description:
      'Tickets NocoBase Studio que les enregistrements peuvent suivre : le titre, la description et l’état de chacun sont lus depuis Studio toutes les quelques minutes, car Studio n’envoie pas de webhooks.',
  },
  capabilities: {
    issues: 'Suivre les tickets et en ouvrir de nouveaux dans un projet.',
  },
  setup: {
    key: 'Dans Studio, créez une clé d’API sous Settings › API keys. La clé d’une personne ouvre les tickets au nom de cette personne ; une clé d’organisation nécessite un responsable par défaut ci-dessous.',
    server:
      'Saisissez l’adresse du serveur Studio avec le chemin de son application, par exemple studio.example.com/main.',
    owner:
      'Facultatif : saisissez l’identifiant de l’utilisateur Studio responsable d’un nouveau ticket lorsque la personne concernée n’a pas de compte Studio avec la même adresse e-mail ; laissé vide, le ticket revient à la personne de la clé.',
    save: 'Enregistrez ; Tester demande au serveur à qui appartient la clé.',
  },
  form: {
    server: 'Adresse du serveur',
    serverInvalid:
      'Saisissez l’adresse du serveur, par exemple studio.example.com/main.',
    token: 'Clé d’API',
    defaultOwner: 'Responsable par défaut',
  },
};

export default frFR;
