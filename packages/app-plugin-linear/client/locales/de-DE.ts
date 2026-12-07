import type { LinearResource } from './en-US.js';

const deDE: LinearResource = {
  connection: {
    title: 'Linear',
    description:
      'Linear-Issues, denen Datensätze folgen können: Titel, Beschreibung und Status werden jeweils aus Linear gelesen.',
  },
  capabilities: {
    issues: 'Issues verfolgen und neue in einem Team anlegen.',
  },
  setup: {
    token:
      'Erstellen Sie in Linear unter Settings › Account › Security & access einen persönlichen API-Schlüssel:',
    settingsPage: 'Linear-Sicherheitseinstellungen',
    webhook:
      'Fügen Sie in Linear unter Settings › API › Webhooks einen Webhook auf die Adresse dieser Anwendung gefolgt von {{endpoint}} für Issue-Ereignisse hinzu.',
    secret:
      'Kopieren Sie das Signing Secret, das Linear für den Webhook anzeigt. Der Webhook ist optional: Ohne ihn werden Issues alle paar Minuten erneut gelesen.',
    endpointLater: 'die nach dem Speichern angezeigte Adresse',
    save: 'Geben Sie hier den Schlüssel und das Signing Secret ein und speichern Sie; Testen prüft den Schlüssel bei Linear.',
  },
  form: {
    webhook:
      'Damit kommen Änderungen an Issues in Sekunden an; ohne ihn werden verknüpfte alle paar Minuten erneut gelesen.',
    token: 'API-Schlüssel',
    tokenHint: 'Verschlüsselt gespeichert; er wird nie wieder angezeigt.',
    webhookSecret: 'Webhook-Signing-Secret',
    webhookSecretHint:
      'Das Secret, das Linear für den Webhook erzeugt hat und mit dem es jede Zustellung signiert.',
  },
};

export default deDE;
