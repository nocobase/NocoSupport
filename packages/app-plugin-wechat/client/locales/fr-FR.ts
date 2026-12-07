import type { WechatResource } from './en-US.js';

const frFR: WechatResource = {
  connection: {
    title: 'WeCom',
    description:
      'Service client WeChat via une application interne WeCom : les clients écrivent à vos comptes dans WeChat.',
    account: 'Organisation',
    accounts_one: '{{count}} compte de service client',
    accounts_many: '{{count}} de comptes de service client',
    accounts_other: '{{count}} comptes de service client',
  },
  capabilities: {
    messaging:
      'Recevoir ce que les clients écrivent à vos comptes dans WeChat et répondre.',
  },
  setup: {
    api: 'Dans la console d’administration de WeCom, ouvrez Gestion des applications → Service client WeChat, choisissez API, sélectionnez une application interne pour l’appeler et associez-lui les comptes à connecter.',
    console: 'console d’administration de WeCom',
    corpId:
      'Copiez le Corp ID en bas de Mon entreprise → Informations sur l’entreprise.',
    secret:
      'Ouvrez l’application sous Gestion des applications → Internes et copiez son Secret. Sa visibilité doit inclure les collègues qui reçoivent les clients.',
    callback:
      'Dans Réception des messages → Réception par API de l’application, générez un Token et une EncodingAESKey, saisissez-les ici et définissez l’URL ci-dessous.',
    ip: 'Ajoutez l’IP publique de ce serveur aux IP de confiance de l’application, sinon les appels échouent avec 60020.',
  },
  form: {
    corpId: 'Corp ID',
    appSecret: 'Secret de l’application',
    secretHint: 'Conservé chiffré ; il n’est plus jamais affiché.',
    callbackToken: 'Token de rappel',
    encodingAesKey: 'EncodingAESKey',
    callbackHint:
      'Comme dans la réception par API de l’application ; conservé chiffré.',
    callbackUrl: 'URL de rappel',
    callbackUrlHint:
      'Une fois enregistrée, WeCom envoie en POST à /api/connections/{ID de la connexion}/webhook. WeCom vérifie aussi l’adresse par une requête GET, à laquelle cette adresse ne répond pas : l’application qui connecte WeCom lui donne une adresse à elle qui y répond.',
  },
};

export default frFR;
