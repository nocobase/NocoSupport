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
    api: 'Dans la console d’administration de WeCom, ouvrez Gestion des applications → Service client WeChat → API, choisissez l’application interne autorisée à l’appeler, puis confiez-lui les comptes de service client à connecter.',
    console: 'console d’administration de WeCom',
    corpId:
      'Copiez le Corp ID en bas de Mon entreprise → Informations sur l’entreprise.',
    secret:
      'Ouvrez l’application sous Gestion des applications → Internes et copiez son Secret. Sa visibilité doit inclure les collègues qui reçoivent les clients.',
    callback:
      'Facultatif : dans Réception des messages → Réception par API de l’application, générez un Token et une EncodingAESKey et saisissez-les ici.',
    url: 'Comme URL, donnez à WeCom l’adresse que votre application lui fournit : WeCom vérifie l’URL par une requête GET, à laquelle l’adresse du webhook ci-dessous ne répond pas.',
    ip: 'Ajoutez l’IP publique de ce serveur aux IP de confiance de l’application, sinon les appels échouent avec 60020.',
  },
  form: {
    webhook:
      'Avec lui, les nouveaux messages des clients arrivent en quelques secondes ; sans lui, ils sont récupérés toutes les 10 minutes.',
    corpId: 'Corp ID',
    appSecret: 'Secret de l’application',
    callbackToken: 'Token de rappel',
    encodingAesKey: 'EncodingAESKey',
  },
};

export default frFR;
