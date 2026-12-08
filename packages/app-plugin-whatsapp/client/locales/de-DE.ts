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
      'Erstellen Sie im Meta-Entwicklerdashboard eine Business-App und fügen Sie WhatsApp hinzu.',
    portal: 'Meta-Entwicklerdashboard',
    number:
      'Kopieren Sie unter WhatsApp › API Setup die Telefonnummern-ID (nicht die Telefonnummer selbst) und die WhatsApp-Business-Konto-ID; ohne die Konto-ID werden keine Nachrichtenvorlagen kopiert.',
    token:
      'Legen Sie einen Systembenutzer mit einem dauerhaften Zugriffstoken an, der das Konto verwalten und Nachrichten senden darf.',
    secret:
      'Kopieren Sie unter App-Einstellungen › Allgemein das App-Geheimnis: Es belegt, dass jede Webhook-Zustellung von Meta stammt.',
    webhook:
      'Legen Sie ein Verifizierungstoken fest und abonnieren Sie den Webhook für messages unter der Rückrufadresse Ihrer Anwendung mit diesem Token.',
  },
  form: {
    phoneNumberId: 'Telefonnummern-ID',
    wabaId: 'WhatsApp-Business-Konto-ID',
    accessToken: 'Zugriffstoken',
    appSecret: 'App-Geheimnis',
    verifyToken: 'Verifizierungstoken',
    number: 'Nummer',
  },
};

export default deDE;
