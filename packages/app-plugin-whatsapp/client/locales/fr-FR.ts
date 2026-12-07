import type { WhatsappResource } from './en-US.js';

const frFR: WhatsappResource = {
  connection: {
    title: 'WhatsApp',
    description:
      'Un numéro WhatsApp Business sur la Cloud API de Meta : les utilisateurs lui écrivent et reçoivent les réponses sur le même numéro.',
    account: 'Numéro',
  },
  capabilities: {
    messaging:
      'Recevoir les messages envoyés au numéro et répondre depuis celui-ci.',
  },
  setup: {
    create:
      'Créez une application de type Business dans le tableau de bord développeurs de Meta et ajoutez-y WhatsApp :',
    portal: 'Tableau de bord développeurs Meta',
    number:
      'Dans WhatsApp › API Setup, copiez l’ID du numéro de téléphone et l’ID du compte WhatsApp Business.',
    token:
      'Créez un utilisateur système avec un jeton d’accès permanent autorisé à gérer le compte et à envoyer des messages.',
    secret:
      'Dans Paramètres de l’application › Général, copiez la clé secrète : elle prouve que chaque envoi du webhook vient de Meta.',
    webhook:
      'Choisissez un jeton de vérification, puis abonnez le webhook à messages à l’adresse de rappel indiquée par votre application, avec ce jeton.',
  },
  form: {
    phoneNumberId: 'ID du numéro de téléphone',
    phoneNumberIdHint: 'L’ID du numéro chez Meta, pas le numéro lui-même.',
    wabaId: 'ID du compte WhatsApp Business',
    wabaIdHint:
      'Le compte dont les modèles de message sont lus ; sans lui, aucun modèle n’est copié.',
    accessToken: 'Jeton d’accès',
    accessTokenHint:
      'Le jeton permanent d’un utilisateur système. Conservé chiffré ; il n’est plus jamais affiché.',
    appSecret: 'Clé secrète de l’application',
    appSecretHint:
      'Vérifie la signature de chaque envoi du webhook. Conservée chiffrée ; elle n’est plus jamais affichée.',
    verifyToken: 'Jeton de vérification',
    verifyTokenHint:
      'Ce que Meta doit présenter en vérifiant l’adresse du webhook. Conservé chiffré.',
    number: 'Numéro',
    numberHint: 'Tel que Meta l’a nommé lors du dernier test.',
  },
};

export default frFR;
