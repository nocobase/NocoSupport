import type { GithubResource } from './en-US.js';

const deDE: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'Der Zugriff eines GitHub-Kontos über ein Token: Datensätze können seinen Issues und Pull Requests folgen, und die Anwendung kann Code, Releases und Dateien seiner Repositories lesen.',
  },
  capabilities: {
    issues:
      'Issues und ihre Kommentare verfolgen und neue in einem Repository anlegen.',
    pullRequests: 'Pull requests und ihre Kommentare verfolgen.',
    code: 'Code, Dateien, Commits und Releases der Repositories lesen, etwa für Agenten.',
  },
  setup: {
    token:
      'Erstellen Sie für die gewünschten Repositories ein Fine-grained Personal Access Token mit {{permissions}}:',
    tokensPage: 'GitHub-Token-Einstellungen',
    webhook:
      'Fügen Sie in jedem Repository unter Settings › Webhooks einen Webhook auf die Adresse dieser Anwendung gefolgt von {{endpoint}} hinzu, mit dem Inhaltstyp application/json und dem unten unter Webhook-Secret generierten Secret.',
    events:
      'Wählen Sie „Let me select individual events“ und aktivieren Sie {{events}}. Der Webhook ist optional: Ohne ihn werden verknüpfte alle paar Minuten erneut gelesen.',
    endpointLater: 'die nach dem Speichern angezeigte Adresse',
    save: 'Geben Sie hier das Token und dasselbe Secret ein und speichern Sie; beim Speichern wird das Token bei GitHub geprüft.',
    saveToken:
      'Geben Sie hier das Token ein und speichern Sie; beim Speichern prüft GitHub das Token und was jede Funktion braucht.',
    permissions: {
      issues: 'Lese- und Schreibzugriff auf Issues',
      pullRequests: 'Lesezugriff auf Pull requests',
      code: 'Lesezugriff auf Contents',
      metadata: 'Lesezugriff auf Metadata',
    },
    permissionsSeparator: ', ',
  },
  form: {
    webhook:
      'Damit kommen Änderungen an Issues und Pull Requests in Sekunden an; ohne ihn werden verknüpfte alle paar Minuten erneut gelesen.',
    token: 'Token',
    tokenHint: 'Verschlüsselt gespeichert; es wird nie wieder angezeigt.',
    webhookSecret: 'Webhook-Secret',
    webhookSecretHint:
      'Das Secret, mit dem GitHub jede Zustellung signiert, an beiden Stellen gleich: Hier generieren und in GitHub kopieren.',
    repositories: 'Repositories',
    repositoriesNone:
      'Das Token erreicht noch kein Repository. Wählen Sie in den Token-Einstellungen Repositories aus und speichern oder testen Sie dann die Verbindung.',
    repositoriesHint:
      'Die Repositories, die das Token erreicht, höchstens 100; aktualisiert beim Speichern oder Testen der Verbindung.',
  },
};

export default deDE;
