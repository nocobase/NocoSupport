import type { ConnectionsResource } from './en-US.js';

const deDE: ConnectionsResource = {
  navigation: {
    integrations: 'Integrationen',
    connections: 'Verbindungen',
    connectionsDescription:
      'Zugangsdaten, Status und Läufe jeder Verbindung zu einer externen Plattform',
  },
  page: {
    title: 'Verbindungen',
    description:
      'Jede Verbindung zu einer externen Plattform: ob sie funktioniert, der letzte Fehler und was sie ausgeführt hat.',
    add: 'Verbindung hinzufügen',
    loading: 'Verbindungen werden geladen…',
    loadFailed: 'Die Verbindungen konnten nicht geladen werden.',
    empty: 'Noch keine Verbindungen.',
    platformMissing: 'Plattform-Plugin nicht registriert',
  },
  actions: {
    retry: 'Erneut versuchen',
    test: 'Testen',
    runs: 'Läufe',
    edit: 'Bearbeiten',
    delete: 'Löschen',
    cancel: 'Abbrechen',
    save: 'Speichern',
    close: 'Schließen',
  },
  columns: {
    name: 'Name',
    platform: 'Plattform',
    state: 'Status',
    lastError: 'Letzter Fehler',
    checkedAt: 'Geprüft',
    actions: 'Aktionen',
  },
  state: {
    disabled: 'Deaktiviert',
    ok: 'Funktioniert',
    error: 'Fehler',
    off: 'Nicht geprüft',
    pausedUntil: 'Pausiert bis {{time}}',
  },
  test: {
    succeeded: 'Die Verbindung funktioniert.',
    failed: 'Der Verbindungstest ist fehlgeschlagen.',
    skipped:
      'Ein anderer Lauf ist im Gange; versuchen Sie es gleich noch einmal.',
  },
  form: {
    createTitle: 'Verbindung hinzufügen',
    editTitle: 'Verbindung bearbeiten',
    platform: 'Plattform',
    choosePlatform: 'Plattform auswählen',
    platformRequired: 'Wählen Sie eine Plattform.',
    name: 'Name',
    nameRequired: 'Geben Sie einen Namen ein.',
    enabled: 'Aktiviert',
    noForm:
      'Das Plugin dieser Plattform stellt hier kein Einstellungsformular bereit, daher lassen sich nur der Name und die Aktivierung ändern.',
    saved: 'Verbindung gespeichert.',
    saveFailed: 'Die Verbindung konnte nicht gespeichert werden.',
    forbidden: 'Sie dürfen Verbindungen nicht ändern.',
    invalidSettings: 'Einige Einstellungen sind ungültig.',
    secretsNotConfigured:
      'Auf dem Server sind keine geheimen Schlüssel konfiguriert (SECRETS_KEYS), daher können keine Zugangsdaten gespeichert werden.',
    secretUnavailable:
      'Die gespeicherten Zugangsdaten lassen sich mit den konfigurierten Schlüsseln nicht öffnen. Geben Sie sie erneut ein.',
  },
  secret: {
    set: 'Gesetzt',
    notSet: 'Nicht gesetzt',
    cleared: 'Wird entfernt',
    keepPlaceholder: 'Gespeichert. Leer lassen, um ihn zu behalten.',
    clear: 'Entfernen',
    undoClear: 'Behalten',
  },
  runs: {
    title: 'Läufe von {{name}}',
    description:
      'Die neuesten Tests, Synchronisierungen und Abrufe, 30 Tage aufbewahrt.',
    loadFailed: 'Die Läufe konnten nicht geladen werden.',
    empty: 'Noch nichts ausgeführt.',
    kind: 'Art',
    state: 'Status',
    startedAt: 'Gestartet',
    detail: 'Ergebnis',
    states: {
      running: 'Läuft',
      succeeded: 'Erfolgreich',
      failed: 'Fehlgeschlagen',
      skipped: 'Übersprungen',
    },
  },
  delete: {
    title: '{{name}} löschen?',
    description:
      'Die Verbindung, ihre gespeicherten Zugangsdaten, ihre Läufe und ihr Webhook-Eingang werden entfernt. Dies kann nicht rückgängig gemacht werden.',
    done: 'Verbindung gelöscht.',
    failed: 'Die Verbindung konnte nicht gelöscht werden.',
  },
};

export default deDE;
