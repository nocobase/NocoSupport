import type { JiraResource } from './en-US.js';

const deDE: JiraResource = {
  connection: {
    title: 'Jira',
    description:
      'Jira-Cloud-Arbeitselemente, denen Datensätze folgen können: Zusammenfassung, Beschreibung und Status werden jeweils aus Jira gelesen.',
  },
  capabilities: {
    issues: 'Arbeitselemente verfolgen und neue in einem Projekt anlegen.',
  },
  setup: {
    token:
      'Melden Sie sich bei Atlassian mit dem Konto an, für das die Verbindung handelt, und erstellen Sie ein API-Token:',
    tokensPage: 'Atlassian-API-Tokens',
    webhook:
      'Erstellen Sie in Jira unter Settings › System › WebHooks einen Webhook auf die Adresse dieser Anwendung gefolgt von {{endpoint}}, mit dem unten unter Webhook-Secret generierten Secret.',
    events:
      'Aktivieren Sie die Issue-Ereignisse created, updated und deleted. Der Webhook ist optional: Ohne ihn werden Arbeitselemente alle paar Minuten erneut gelesen.',
    endpointLater: 'die nach dem Speichern angezeigte Adresse',
    save: 'Geben Sie hier die Site, die E-Mail des Kontos, das Token und dasselbe Secret ein und speichern Sie; Testen meldet sich bei Jira an.',
  },
  form: {
    webhook:
      'Damit kommen Änderungen an Arbeitselementen in Sekunden an; ohne ihn werden verknüpfte alle paar Minuten erneut gelesen.',
    site: 'Site',
    siteHint: 'Ihre Jira-Cloud-Site, etwa acme.atlassian.net.',
    email: 'Konto-E-Mail',
    emailHint: 'Die E-Mail des Kontos, zu dem das API-Token gehört.',
    token: 'API-Token',
    tokenHint: 'Verschlüsselt gespeichert; es wird nie wieder angezeigt.',
    webhookSecret: 'Webhook-Secret',
    webhookSecretHint:
      'Das Secret, mit dem Jira jede Zustellung signiert, an beiden Stellen gleich: Hier generieren und in Jira kopieren.',
  },
};

export default deDE;
