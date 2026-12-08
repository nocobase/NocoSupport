import type { WechatResource } from './en-US.js';

const deDE: WechatResource = {
  connection: {
    title: 'WeCom',
    description:
      'WeChat-Kundenservice über eine eigene WeCom-App: Kunden schreiben Ihren Konten in WeChat.',
    account: 'Organisation',
    accounts_one: '{{count}} Kundenservice-Konto',
    accounts_other: '{{count}} Kundenservice-Konten',
  },
  capabilities: {
    messaging:
      'Empfangen, was Kunden Ihren Konten in WeChat schreiben, und antworten.',
  },
  setup: {
    api: 'Öffnen Sie in der WeCom-Verwaltungskonsole App-Verwaltung → WeChat-Kundenservice → API, wählen Sie die eigene App, die die Schnittstelle aufrufen darf, und übergeben Sie ihr die Kundenservice-Konten, die verbunden werden sollen.',
    console: 'WeCom-Verwaltungskonsole',
    corpId:
      'Kopieren Sie die Corp ID unten unter Mein Unternehmen → Unternehmensinformationen.',
    secret:
      'Öffnen Sie die App unter App-Verwaltung → Eigene und kopieren Sie ihr Secret. Ihre Sichtbarkeit muss die Kollegen umfassen, die Kunden betreuen.',
    callback:
      'Optional: Erzeugen Sie in den API-Empfangseinstellungen der App (Nachrichten empfangen) ein Token und einen EncodingAESKey und geben Sie sie hier ein.',
    url: 'Geben Sie WeCom als URL die Adresse, die Ihre Anwendung dafür bereitstellt: WeCom prüft die URL mit einer GET-Anfrage, die die Webhook-Adresse unten nicht beantwortet.',
    ip: 'Tragen Sie die öffentliche IP dieses Servers bei den vertrauenswürdigen IPs der App ein, sonst schlagen Aufrufe mit 60020 fehl.',
  },
  form: {
    webhook:
      'Damit kommen neue Kundennachrichten innerhalb von Sekunden an; ohne ihn werden sie alle 10 Minuten abgerufen.',
    corpId: 'Corp ID',
    appSecret: 'App-Secret',
    callbackToken: 'Callback-Token',
    encodingAesKey: 'EncodingAESKey',
  },
};

export default deDE;
