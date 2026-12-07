import type { GithubResource } from './en-US.js';

const frFR: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'Un compte GitHub connecté par un jeton, et les dépôts auxquels il a accès.',
    repositories_one: '{{count}} dépôt',
    repositories_many: '{{count}} de dépôts',
    repositories_other: '{{count}} dépôts',
  },
  capabilities: {
    issues:
      'Suivre les issues et leurs commentaires, et en ouvrir de nouvelles dans un dépôt.',
    pullRequests: 'Suivre les pull requests et leurs commentaires.',
    code: 'Lire le code, les fichiers, les commits et les versions des dépôts, par exemple pour les agents.',
  },
  setup: {
    token:
      'Dans les {{page}}, créez pour les dépôts voulus un jeton d’accès personnel à granularité fine avec {{permissions}}, et saisissez-le ci-dessous sous Jeton.',
    tokensPage: 'Paramètres des jetons GitHub',
    webhook:
      'Facultatif : dans Settings › Webhooks de chaque dépôt, ajoutez un webhook vers l’adresse de cette application suivie de {{endpoint}}, avec le type de contenu application/json et le secret généré ci-dessous sous Secret du webhook ; choisissez « Let me select individual events » et cochez {{events}}.',
    endpointLater: 'l’adresse affichée après l’enregistrement',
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
      'Avec lui, les changements et commentaires des issues et pull requests arrivent en quelques secondes ; sans lui, celles qui sont liées sont relues toutes les quelques minutes.',
    token: 'Jeton',
    webhookSecret: 'Secret du webhook',
    repositories: 'Dépôts',
    repositoriesNone:
      'Le jeton n’atteint encore aucun dépôt. Choisissez des dépôts dans les paramètres du jeton, puis enregistrez ou testez la connexion.',
    repositoriesHint:
      'Les dépôts que le jeton atteint, 100 au plus, mis à jour à l’enregistrement ou au test de la connexion.',
  },
};

export default frFR;
