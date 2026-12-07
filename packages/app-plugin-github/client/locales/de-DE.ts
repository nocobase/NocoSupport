import type { GithubResource } from './en-US.js';

const deDE: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'Ein über ein Token verbundenes GitHub-Konto und die Repositories, auf die es zugreifen kann.',
    repositories_one: '{{count}} Repository',
    repositories_other: '{{count}} Repositories',
  },
  capabilities: {
    issues:
      'Issues und ihre Kommentare verfolgen und neue in einem Repository anlegen.',
    pullRequests: 'Pull requests und ihre Kommentare verfolgen.',
    code: 'Code, Dateien, Commits und Releases der Repositories lesen, etwa für Agenten.',
  },
  setup: {
    token:
      'Erstellen Sie in den {{page}} für die gewünschten Repositories ein Fine-grained Personal Access Token mit {{permissions}} und tragen Sie es unten unter Token ein.',
    tokensPage: 'GitHub-Token-Einstellungen',
    webhook:
      'Optional: Fügen Sie in jedem Repository unter Settings › Webhooks einen Webhook auf die Adresse dieser Anwendung gefolgt von {{endpoint}} hinzu, mit dem Inhaltstyp application/json und dem unten unter Webhook-Secret generierten Secret; wählen Sie „Let me select individual events“ und aktivieren Sie {{events}}.',
    endpointLater: 'die nach dem Speichern angezeigte Adresse',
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
      'Damit kommen Änderungen und Kommentare an Issues und Pull Requests in Sekunden an; ohne ihn werden verknüpfte alle paar Minuten erneut gelesen.',
    token: 'Token',
    webhookSecret: 'Webhook-Secret',
    repositories: 'Repositories',
    repositoriesNone:
      'Das Token erreicht noch kein Repository. Wählen Sie in den Token-Einstellungen Repositories aus und speichern oder testen Sie dann die Verbindung.',
    repositoriesHint:
      'Die Repositories, die das Token erreicht, höchstens 100; aktualisiert beim Speichern oder Testen der Verbindung.',
  },
};

export default deDE;
