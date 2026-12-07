import type { LinearResource } from './en-US.js';

const frFR: LinearResource = {
  connection: {
    title: 'Linear',
    description:
      'Issues Linear que les enregistrements peuvent suivre : le titre, la description et l’état de chacune sont lus depuis Linear.',
  },
  capabilities: {
    issues: 'Suivre les issues et en ouvrir de nouvelles dans une équipe.',
  },
  setup: {
    token:
      'Créez une clé d’API personnelle dans Linear, sous Settings › Account › Security & access :',
    settingsPage: 'Paramètres de sécurité Linear',
    webhook:
      'Dans Linear, sous Settings › API › Webhooks, ajoutez un webhook vers l’adresse de cette application suivie de {{endpoint}}, pour les événements Issue.',
    secret:
      'Copiez le secret de signature que Linear affiche pour le webhook. Le webhook est facultatif : sans lui, les issues sont relues toutes les quelques minutes.',
    endpointLater: 'l’adresse affichée après l’enregistrement',
    save: 'Saisissez ici la clé et le secret de signature, puis enregistrez ; Tester vérifie la clé auprès de Linear.',
  },
  form: {
    webhook:
      'Avec lui, les changements des issues arrivent en quelques secondes ; sans lui, celles qui sont liées sont relues toutes les quelques minutes.',
    token: 'Clé d’API',
    tokenHint: 'Conservée chiffrée ; elle n’est plus jamais affichée.',
    webhookSecret: 'Secret de signature du webhook',
    webhookSecretHint:
      'Le secret que Linear a créé pour le webhook et avec lequel il signe chaque livraison.',
  },
};

export default frFR;
