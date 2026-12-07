import type { WhatsappResource } from './en-US.js';

const deDE: WhatsappResource = {
  connection: {
    title: 'WhatsApp',
    description:
      'Eine WhatsApp-Business-Nummer über Metas Cloud API: Nutzer schreiben ihr und erhalten Antworten auf derselben Nummer.',
    account: 'Nummer',
  },
  capabilities: {
    messaging: 'Nachrichten an die Nummer empfangen und von ihr aus antworten.',
  },
  setup: {
    create:
      'Erstellen Sie im Meta-Entwicklerdashboard eine Business-App und fügen Sie WhatsApp hinzu:',
    portal: 'Meta-Entwicklerdashboard',
    number:
      'Kopieren Sie unter WhatsApp › API Setup die Telefonnummern-ID und die WhatsApp-Business-Konto-ID.',
    token:
      'Legen Sie einen Systembenutzer mit einem dauerhaften Zugriffstoken an, der das Konto verwalten und Nachrichten senden darf.',
    secret:
      'Kopieren Sie unter App-Einstellungen › Allgemein das App-Geheimnis: Es belegt, dass jede Webhook-Zustellung von Meta stammt.',
    webhook:
      'Legen Sie ein Verifizierungstoken fest und abonnieren Sie den Webhook für messages unter der Rückrufadresse Ihrer Anwendung mit diesem Token.',
  },
  form: {
    phoneNumberId: 'Telefonnummern-ID',
    phoneNumberIdHint:
      'Die ID der Nummer bei Meta, nicht die Telefonnummer selbst.',
    wabaId: 'WhatsApp-Business-Konto-ID',
    wabaIdHint:
      'Das Konto, aus dem die Nachrichtenvorlagen gelesen werden; ohne sie werden keine Vorlagen kopiert.',
    accessToken: 'Zugriffstoken',
    accessTokenHint:
      'Das dauerhafte Token eines Systembenutzers. Verschlüsselt gespeichert und nie wieder angezeigt.',
    appSecret: 'App-Geheimnis',
    appSecretHint:
      'Prüft die Signatur jeder Webhook-Zustellung. Verschlüsselt gespeichert und nie wieder angezeigt.',
    verifyToken: 'Verifizierungstoken',
    verifyTokenHint:
      'Was Meta beim Prüfen der Webhook-Adresse vorlegen muss. Verschlüsselt gespeichert.',
    number: 'Nummer',
    numberHint: 'Wie Meta sie beim letzten Test benannt hat.',
  },
};

export default deDE;
