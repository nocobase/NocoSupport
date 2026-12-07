import type { JiraResource } from './en-US.js';

const frFR: JiraResource = {
  connection: {
    title: 'Jira',
    description:
      'Éléments de travail Jira Cloud que les enregistrements peuvent suivre : le résumé, la description et le statut de chacun sont lus depuis Jira.',
  },
  capabilities: {
    issues:
      'Suivre les éléments de travail et en ouvrir de nouveaux dans un projet.',
  },
  setup: {
    token:
      'Connectez-vous à Atlassian avec le compte au nom duquel agit la connexion et créez un jeton d’API :',
    tokensPage: 'Jetons d’API Atlassian',
    webhook:
      'Dans Jira, sous Settings › System › WebHooks, créez un webhook vers l’adresse de cette application suivie de {{endpoint}}, avec le secret généré ci-dessous sous Secret du webhook.',
    events:
      'Cochez les événements Issue created, updated et deleted. Le webhook est facultatif : sans lui, les éléments de travail sont relus toutes les quelques minutes.',
    endpointLater: 'l’adresse affichée après l’enregistrement',
    save: 'Saisissez ici le site, l’e-mail du compte, le jeton et le même secret, puis enregistrez ; Tester se connecte à Jira.',
  },
  form: {
    webhook:
      'Avec lui, les changements des éléments de travail arrivent en quelques secondes ; sans lui, ceux qui sont liés sont relus toutes les quelques minutes.',
    site: 'Site',
    siteHint: 'Votre site Jira Cloud, par exemple acme.atlassian.net.',
    email: 'E-mail du compte',
    emailHint: 'L’e-mail du compte auquel appartient le jeton d’API.',
    token: 'Jeton d’API',
    tokenHint: 'Conservé chiffré ; il n’est plus jamais affiché.',
    webhookSecret: 'Secret du webhook',
    webhookSecretHint:
      'Le secret avec lequel Jira signe chaque livraison, identique aux deux endroits : générez-le ici et copiez-le dans Jira.',
  },
};

export default frFR;
