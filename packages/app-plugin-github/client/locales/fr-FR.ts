import type { GithubResource } from './en-US.js';

const frFR: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'L’accès d’un compte GitHub, par un jeton : les enregistrements peuvent suivre ses issues et pull requests, et l’application peut lire le code, les versions et les fichiers de ses dépôts.',
  },
  capabilities: {
    issues:
      'Suivre les issues et leurs commentaires, et en ouvrir de nouvelles dans un dépôt.',
    pullRequests: 'Suivre les pull requests et leurs commentaires.',
    code: 'Lire le code, les fichiers, les commits et les versions des dépôts, par exemple pour les agents.',
  },
  setup: {
    token:
      'Créez pour les dépôts voulus un jeton d’accès personnel à granularité fine avec {{permissions}} :',
    tokensPage: 'Paramètres des jetons GitHub',
    webhook:
      'Dans Settings › Webhooks de chaque dépôt, ajoutez un webhook vers l’adresse de cette application suivie de {{endpoint}}, avec le type de contenu application/json et le secret généré ci-dessous sous Secret du webhook.',
    events:
      'Choisissez « Let me select individual events » et cochez {{events}}. Le webhook est facultatif : sans lui, les éléments liés sont relus toutes les quelques minutes.',
    endpointLater: 'l’adresse affichée après l’enregistrement',
    save: 'Saisissez ici le jeton et le même secret, puis enregistrez ; l’enregistrement vérifie le jeton auprès de GitHub.',
    saveToken:
      'Saisissez ici le jeton et enregistrez ; l’enregistrement vérifie auprès de GitHub le jeton et ce dont chaque fonction a besoin.',
    permissions: {
      issues: 'Issues en lecture et écriture',
      pullRequests: 'Pull requests en lecture seule',
      code: 'Contents en lecture seule',
      metadata: 'Metadata en lecture seule',
    },
    permissionsSeparator: ', ',
  },
  form: {
    webhook:
      'Avec lui, les changements des issues et pull requests arrivent en quelques secondes ; sans lui, celles qui sont liées sont relues toutes les quelques minutes.',
    token: 'Jeton',
    tokenHint: 'Conservé chiffré ; il n’est plus jamais affiché.',
    webhookSecret: 'Secret du webhook',
    webhookSecretHint:
      'Le secret avec lequel GitHub signe chaque livraison, identique aux deux endroits : générez-le ici et copiez-le dans GitHub.',
    repositories: 'Dépôts',
    repositoriesNone:
      'Le jeton n’atteint encore aucun dépôt. Choisissez des dépôts dans les paramètres du jeton, puis enregistrez ou testez la connexion.',
    repositoriesHint:
      'Les dépôts que le jeton atteint, 100 au plus, mis à jour à l’enregistrement ou au test de la connexion.',
  },
};

export default frFR;
