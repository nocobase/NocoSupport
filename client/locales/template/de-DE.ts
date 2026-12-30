import type { SystemResource } from '../system/en-US.js';

/**
 * The template's copy (`../system/en-US.ts`: the shell, the sign-in pages, shared components, the Settings pages and the
 * Database Explorer) in de-DE. The template does not ship this language, so this file is the application's own and a
 * template upgrade leaves it alone; one that adds keys to the English fails the type check here until they are
 * translated. Taken from NocoCRM's translation of the same template copy.
 */
const system: SystemResource = {
  databaseExplorer: {
    title: 'Datenbank-Explorer',
    description:
      'Datenbankverbindungen, Tabellenstrukturen, Indizes und Constraints schreibgeschützt ansehen.',
    connection: 'Verbindung',
    chooseConnection: 'Verbindung auswählen',
    defaultConnection: 'Standard',
    schemaManagement: {
      managed: 'Von der Anwendung verwaltet',
      external: 'Extern verwaltet',
    },
    tables: 'Tabellen',
    tablesIn: 'Tabellen in {{connection}}',
    searchTables: 'Nach Tabellenname oder Titel suchen',
    clearSearch: 'Suche löschen',
    tableCount_one: '{{count}} Tabelle',
    tableCount_other: '{{count}} Tabellen',
    tablesMatched_one: '{{count}} passende Tabelle von {{total}}',
    tablesMatched_other: '{{count}} passende Tabellen von {{total}}',
    loadingTables_one: 'Tabellen werden geladen… {{count}} bisher gelesen',
    loadingTables_other: 'Tabellen werden geladen… {{count}} bisher gelesen',
    truncated_one:
      'Nur die erste Tabelle ({{count}}) wird aufgeführt; die Suche umfasst nur diese Tabelle.',
    truncated_other:
      'Nur die ersten {{count}} Tabellen werden aufgeführt; die Suche umfasst nur diese Tabellen.',
    partial_one:
      'Das Laden wurde nach {{count}} Tabelle abgebrochen; die Suche umfasst nur diese Tabelle.',
    partial_other:
      'Das Laden wurde nach {{count}} Tabellen abgebrochen; die Suche umfasst nur diese Tabellen.',
    selectedHidden: 'Die geöffnete Tabelle „{{table}}“ passt nicht zur Suche.',
    kind: {
      table: 'Tabelle',
      view: 'Ansicht',
      materializedView: 'Materialisierte Ansicht',
    },
    kindLabel: 'Art',
    collectionName: 'Name',
    tableName: 'Tabelle',
    schema: 'Schema',
    fields: 'Felder',
    fieldsOf: 'Felder von {{table}}',
    searchFields: 'Nach Feldname, Titel, Beschreibung oder Typ suchen',
    fieldCount_one: '{{count}} Feld',
    fieldCount_other: '{{count}} Felder',
    fieldsMatched_one: '{{count}} passendes Feld von {{total}}',
    fieldsMatched_other: '{{count}} passende Felder von {{total}}',
    column: {
      field: 'Feld',
      type: 'Typ und Eigenschaften',
      nullable: 'Nullwerte erlaubt',
      references: 'Verweist auf',
    },
    primaryKey: 'Primärschlüssel',
    yes: 'Ja',
    no: 'Nein',
    notReported: 'Nicht angegeben',
    notApplicable: 'Nicht zutreffend',
    relationNullable: 'Beziehung, keine Spalte',
    nullableTag: {
      yes: 'Nullwerte erlaubt',
      no: 'Nicht null',
      unknown: 'Nullwerte nicht angegeben',
    },
    none: 'Keine',
    warnings_one: '{{count}} Prüfhinweis',
    warnings_other: '{{count}} Prüfhinweise',
    warningDescription: 'Einige Angaben sind möglicherweise unvollständig.',
    backToTables: 'Alle Tabellen',
    selectTable: 'Wählen Sie eine Tabelle, um ihre Felder anzuzeigen.',
    loading: 'Wird geladen',
    signIn: 'Anmelden',
    retry: 'Erneut versuchen',
    notice: {
      unauthenticated: 'Sitzung abgelaufen',
      forbidden: 'Sie haben keine Berechtigung, Datenbanken zu durchsuchen',
      connectionNotFound: 'Diese Verbindung existiert nicht',
      tableNotFound: 'Diese Tabelle existiert in der Verbindung nicht',
      unavailable: 'Die Datenbank ist derzeit nicht verfügbar',
      failed: 'Datenbankinformationen konnten nicht geladen werden',
      noConnections: 'Es sind keine Datenbankverbindungen konfiguriert',
      noTables: 'Diese Verbindung hat keine Tabellen',
      noFields: 'Diese Tabelle hat keine Felder',
      unresolvable:
        'Die gespeicherte Definition dieser Tabelle stimmt nicht mit der Datenbank überein und kann nicht angezeigt werden. Bitten Sie einen Administrator, beides abzugleichen.',
      nameConflict:
        'Der Name einer Tabelle passt nicht zu den Namensregeln der Verbindung, oder zwei Tabellen erhalten nach diesen Regeln denselben Namen, daher können die Tabellen nicht aufgelistet werden. Benennen Sie die Tabelle um oder ändern Sie die Namenseinstellungen der Verbindung.',
      tableNameConflict:
        'Der Name dieser Tabelle passt nicht zu den Namensregeln der Verbindung oder ergibt denselben Namen wie eine andere Tabelle, daher können ihre Details nicht angezeigt werden. Benennen Sie die Tabelle um oder ändern Sie die Namenseinstellungen der Verbindung.',
      readDenied: 'Das Datenbankkonto darf dieses Schema nicht lesen',
      invalidRequest: 'Die Datenbank hat diese Anfrage abgelehnt',
      timeout: 'Die Datenbank hat nicht rechtzeitig geantwortet',
    },
    hint: {
      noConnections:
        'Fügen Sie in config.yml unter database.connections eine hinzu und starten Sie die Anwendung neu.',
      noTables:
        'Tabellen erscheinen hier, sobald sie in dieser Datenbank angelegt werden.',
      noFields:
        'Felder erscheinen hier, sobald sie dieser Tabelle hinzugefügt werden.',
    },
    refresh: 'Aktualisieren',
    tableComment: 'Kommentar:',
    structureView: 'Strukturansicht',
    view: { logical: 'Logische Definition', physical: 'Physische Struktur' },
    attribute: {
      default: 'Standardwert {{value}}',
      autoIncrement: 'Automatisch hochzählend',
      unique: 'Eindeutig',
      length: 'Länge {{value}}',
      precision: 'Genauigkeit {{value}}',
      values_one: '{{count}} Option',
      values_other: '{{count}} Optionen',
    },
    relation: {
      belongsTo: 'Viele zu eins',
      hasOne: 'Eins zu eins',
      hasMany: 'Eins zu viele',
      belongsToMany: 'Viele zu viele',
    },
    indexes: 'Indizes',
    constraints: 'Constraints',
    itemCount_one: '{{count}} Eintrag',
    itemCount_other: '{{count}} Einträge',
    index: { partial: 'Partiell', valid: 'Gültig', invalid: 'Ungültig' },
    sql: {
      viewDefinition: 'Ansichtsdefinition (schreibgeschütztes SQL)',
      copy: 'SQL kopieren',
      copied: 'SQL kopiert',
      copyFailed: 'SQL konnte nicht kopiert werden',
      expand: 'Alles anzeigen',
      collapse: 'Weniger anzeigen',
    },
    physical: {
      loading: 'Physische Struktur wird gelesen',
      columns: 'Spalten',
      foreignKeys: 'Fremdschlüssel',
      indexes: 'Indizes',
      constraints: 'Eindeutigkeits- und Check-Constraints',
      noDefault: 'Kein Standardwert',
    },
    warning: {
      partial: 'Von {{aspect}} konnte nur ein Teil gelesen werden.',
      incomplete: 'Von {{aspect}} konnte nur ein Teil gelesen werden.',
      unsupported: 'Diese Datenbank liefert keine Angaben zu {{aspect}}.',
      jsonDefault:
        'Der Standardwert eines JSON-Felds ist kein gültiges JSON; er wird so angezeigt, wie die Datenbank ihn geschrieben hat.',
    },
    aspect: {
      columns: 'Spalten',
      primaryKey: 'Primärschlüssel',
      uniqueConstraints: 'Eindeutigkeits-Constraints',
      indexes: 'Indizes',
      foreignKeys: 'Fremdschlüssel',
      checkConstraints: 'Check-Constraints',
      comments: 'Kommentare',
      viewDefinition: 'Ansichtsdefinition',
      unknown: 'Struktur',
    },
  },
  pendingFeedback: {
    working: 'Wird bearbeitet…',
    longWait: 'Das dauert länger als gewöhnlich. Sie können weiter warten.',
  },
  taskProgress: {
    queued: 'Wartet auf den Start',
    running: 'Läuft',
    completed: 'Abgeschlossen',
    failed: 'Fehlgeschlagen',
    canceled: 'Abgebrochen',
    count: '{{processed}} von {{total}}',
    processed: '{{processed}} verarbeitet',
    background: 'Es läuft weiter, wenn Sie diese Seite verlassen.',
  },
  listFeedback: {
    loading: 'Wird geladen',
    forbidden: 'Zugriff verweigert',
    unauthenticated: 'Sitzung abgelaufen',
    refreshFailed:
      'Aktualisierung fehlgeschlagen; frühere Daten werden angezeigt',
    retry: 'Erneut versuchen',
    retrying: 'Wird erneut versucht…',
    clear: 'Filter zurücksetzen',
    signIn: 'Anmelden',
  },
  flowDiagram: {
    controls: 'Diagrammsteuerung',
    fitView: 'Einpassen',
    fullscreen: 'Vollbild',
    exitFullscreen: 'Vollbild beenden',
    escapeHint: 'Zum Beenden Esc drücken',
    leavesTo: 'Führt zu',
    arrivesFrom: 'Kommt von',
    otherRoutes: 'Weitere Wege',
    minimap: 'Diagrammübersicht',
    configure: 'Konfigurieren',
    overview: 'Diagrammübersicht',
    actualSize: 'Originalgröße',
    states: 'Zustände',
    transitions: 'Übergänge',
    configurable: 'Parameter',
    current: 'Aktuell',
    visited: 'Durchlaufen',
    initial: 'Anfang',
    final: 'Ende',
    state: 'Zustand',
    zoomOut: 'Verkleinern',
    zoomIn: 'Vergrößern',
    fit: 'Einpassen',
    empty: 'Keine Zustände vorhanden.',
    loading: 'Diagramm wird angeordnet…',
    failed: 'Dieses Diagramm kann nicht angeordnet werden.',
    nodeHelp:
      'Drücken Sie die Eingabe- oder Leertaste, um einen Zustand auszuwählen.',
    edgeHelp:
      'Drücken Sie die Eingabe- oder Leertaste, um einen Übergang auszuwählen.',
  },
  settings: {
    listChanged: 'Die Liste hat sich geändert. Versuchen Sie es erneut.',
    setup: {
      title: 'Voraussetzungen der Funktion',
      checking: 'Aktuelle Konfiguration wird geprüft…',
      checkAgain: 'Erneut prüfen',
      ready: 'Die geprüften Voraussetzungen sind erfüllt.',
      missing: 'Prüfen Sie die folgenden Konfigurationspunkte.',
      manageMembers: 'Mitglieder verwalten',
      manageMembersFor: 'Mitglieder von {{role}} verwalten',
      unavailable:
        'Die Prüfung ist gerade nicht möglich. Versuchen Sie es erneut.',
      signIn:
        'Ihre Sitzung ist abgelaufen. Melden Sie sich erneut an, um die Konfiguration zu prüfen.',
      forbidden:
        'Sie haben keinen Zugriff, um diese Konfiguration zu prüfen. Wenden Sie sich an einen Administrator.',
      invalid:
        'Diese Voraussetzung konnte nicht überprüft werden. Bitten Sie die Betreuer der Anwendung, ihre Konfiguration zu prüfen.',
    },
    permissionManagement: 'Berechtigungsverwaltung',
    defaultAccess: {
      title: 'Standard-Datenbereiche',
    },
    identityConflict:
      'Diese E-Mail-Adresse oder dieser Benutzername wird bereits verwendet.',
    signInAgain: 'Erneut anmelden',
    title: 'Systemeinstellungen',
    back: 'Zurück',
    navigation: 'Einstellungsnavigation',
    personal: {
      title: 'Persönliche Einstellungen',
      navigation: 'Navigation der persönlichen Einstellungen',
      empty: 'Es gibt noch keine persönlichen Einstellungen.',
      appearance: {
        title: 'Präferenzen',
        description: 'Wählen Sie Oberflächensprache, Farbmodus und Design.',
        pageDescription:
          'Wählen Sie Ihre eigene Oberflächensprache, Ihren Farbmodus und Ihr Design. Änderungen gelten nur für Ihr Konto.',
        languageSection: 'Sprache',
        language: 'Oberflächensprache',
        appearanceSection: 'Farbmodus und Design',
        preset: 'Design',
      },
    },
    home: {
      empty: 'Für Sie sind noch keine Einstellungen verfügbar.',
    },
    permissionManagementDescription:
      'Legen Sie fest, was jede Rolle öffnen und tun darf und welche Daten sie sieht.',
    users: 'Benutzer',
    roles: 'Rollen und Berechtigungen',
    newUser: 'Neuer Benutzer',
    newRole: 'Neue Rolle',
    editRole: 'Rolle bearbeiten',
    name: 'Name',
    enabled: 'Aktiviert',
    disabled: 'Deaktiviert',
    cancel: 'Abbrechen',
    saving: 'Wird gespeichert…',
    confirm: 'Bestätigen',
    discardTitle: 'Änderungen verwerfen?',
    discardHint: 'Ihre ungespeicherten Änderungen gehen verloren.',
    failed:
      'Die Anfrage konnte nicht abgeschlossen werden. Versuchen Sie es erneut.',
    invalidRequest:
      'Einige Werte sind ungültig. Prüfen Sie Ihre Eingaben oder Filter und versuchen Sie es erneut.',
    retry: 'Erneut versuchen',
    loading: 'Wird geladen',
    denied: 'Sie haben keinen Zugriff. Wenden Sie sich an einen Administrator.',
    missing: 'Dieser Datensatz existiert nicht oder wurde gelöscht.',
    conflict:
      'Die Anfrage steht im Konflikt mit den aktuellen Daten. Prüfen Sie den neuesten Stand, bevor Sie es erneut versuchen.',
    sessionEnded: 'Ihre Sitzung ist abgelaufen. Melden Sie sich erneut an.',
    access: 'Zugriff',
    open: 'Systemeinstellungen öffnen',
    leave: 'Systemeinstellungen verlassen',
    search: 'Einstellungen durchsuchen',
    clearSearch: 'Suche löschen',
    noMatches: 'Keine passenden Einstellungen',
  },
  'auth.passwordResetSuccess':
    'Ihr Passwort wurde zurückgesetzt. Melden Sie sich mit Ihrem neuen Passwort an.',
  'auth.requestNewResetLink': 'Neuen Link zum Zurücksetzen anfordern',
  formFeedback: {
    required: 'Füllen Sie dieses Feld aus.',
    invalidValue: 'Prüfen Sie diesen Wert.',
    field:
      'Dieser Wert wurde abgelehnt. Prüfen Sie ihn und versuchen Sie es erneut.',
    invalid: 'Prüfen Sie die markierten Felder und versuchen Sie es erneut.',
    failed:
      'Speichern nicht möglich. Ihre Eingaben bleiben erhalten. Versuchen Sie es erneut.',
    network:
      'Keine Verbindung möglich. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut. Ihre Eingaben bleiben erhalten.',
    denied:
      'Mit Ihrem aktuellen Zugriff können Sie dieses Formular nicht senden. Ihre Eingaben bleiben erhalten.',
  },
  'deviceApproval.title': 'Gerät autorisieren',
  'deviceApproval.description':
    'Eine Befehlszeile oder ein anderes Gerät möchte sich in Ihrem Namen anmelden. Genehmigen Sie dies nur, wenn Sie die Anmeldung selbst gestartet haben.',
  'deviceApproval.enterCode': 'Geben Sie den Code ein, den Ihr Gerät anzeigt.',
  'deviceApproval.codeLabel': 'Code',
  'deviceApproval.continue': 'Weiter',
  'deviceApproval.checking': 'Code wird geprüft…',
  'deviceApproval.confirm':
    'Prüfen Sie, ob dieser Code mit dem auf Ihrem Gerät angezeigten übereinstimmt.',
  'deviceApproval.client': 'Angefordert von {{client}}',
  'deviceApproval.approve': 'Genehmigen',
  'deviceApproval.approving': 'Wird genehmigt…',
  'deviceApproval.deny': 'Ablehnen',
  'deviceApproval.denying': 'Wird abgelehnt…',
  'deviceApproval.approved':
    'Gerät genehmigt. Kehren Sie zum Terminal zurück, um fortzufahren; Sie können diese Seite schließen.',
  'deviceApproval.denied':
    'Anfrage abgelehnt. Das Gerät wurde nicht angemeldet; Sie können diese Seite schließen.',
  'deviceApproval.expired':
    'Dieser Code ist abgelaufen. Starten Sie die Anmeldung auf Ihrem Gerät erneut.',
  'deviceApproval.invalid':
    'Dieser Code ist ungültig. Vergleichen Sie ihn mit Ihrem Gerät und versuchen Sie es erneut.',
  'deviceApproval.notYours':
    'Dieser Code wird bereits von einem anderen Konto genehmigt.',
  'deviceApproval.error': 'Etwas ist schiefgelaufen. Versuchen Sie es erneut.',
  'deviceApproval.retry': 'Erneut versuchen',
  'deviceApproval.otherCode': 'Anderen Code eingeben',
  'auth.welcome': 'Willkommen zurück',
  'auth.loginDescription':
    'Melden Sie sich mit Benutzername oder E-Mail und Passwort an.',
  'auth.registerTitle': 'Konto erstellen',
  'auth.registerDescription': 'Erstellen Sie ein Konto, um loszulegen.',
  'auth.registrationAccepted': 'Registrierungsanfrage gesendet',
  'auth.registrationGuidance':
    'Versuchen Sie, sich mit dem gesendeten Benutzernamen und Passwort anzumelden. Gibt es für diese E-Mail-Adresse bereits ein Konto, werden die neuen Angaben nicht übernommen. Melden Sie sich mit Ihrem ursprünglichen Konto an oder setzen Sie Ihr Passwort zurück. Folgen Sie vor der Anmeldung allen Bestätigungsanweisungen der Anwendung.',
  'auth.forgotTitle': 'Passwort vergessen',
  'auth.forgotDescription':
    'Geben Sie Ihre E-Mail-Adresse ein. Falls das Konto existiert, senden wir einen Link zum Zurücksetzen.',
  'auth.passwordResetUnavailable':
    'Das Zurücksetzen des Passworts durch Benutzer ist nicht aktiviert. Wenden Sie sich an einen Administrator, um Ihr Passwort zurückzusetzen.',
  'auth.capabilityLoadFailed':
    'Es konnte nicht geprüft werden, ob das Zurücksetzen des Passworts verfügbar ist.',
  'auth.retry': 'Erneut versuchen',
  'auth.loading': 'Wird geladen',
  'auth.resetDescription': 'Wählen Sie ein neues Passwort für Ihr Konto.',
  'auth.resetTitle': 'Passwort zurücksetzen',
  'auth.identifier': 'Benutzername oder E-Mail',
  'auth.password': 'Passwort',
  'auth.signIn': 'Anmelden',
  'auth.signingIn': 'Anmeldung läuft…',
  'auth.hidePassword': 'Passwort ausblenden',
  'auth.showPassword': 'Passwort anzeigen',
  'auth.forgotLink': 'Passwort vergessen?',
  'auth.noAccount': 'Noch kein Konto?',
  'auth.signUp': 'Registrieren',
  'auth.createAccount': 'Konto erstellen',
  'auth.creatingAccount': 'Konto wird erstellt…',
  'auth.name': 'Name',
  'auth.username': 'Benutzername',
  'auth.email': 'E-Mail',
  'auth.confirmPassword': 'Passwort bestätigen',
  'auth.existingAccount': 'Sie haben bereits ein Konto?',
  'auth.passwordMismatch': 'Die Passwörter stimmen nicht überein.',
  'auth.resetting': 'Wird zurückgesetzt…',
  'auth.newPassword': 'Neues Passwort',
  'auth.confirmNewPassword': 'Neues Passwort bestätigen',
  'auth.invalidResetLink':
    'Dieser Link zum Zurücksetzen des Passworts ist ungültig oder abgelaufen.',
  'auth.backToSignIn': 'Zurück zur Anmeldung',
  'auth.sendResetLink': 'Link zum Zurücksetzen senden',
  'auth.sending': 'Wird gesendet…',
  'auth.resetSent':
    'Falls das Konto existiert, wurde ein Link zum Zurücksetzen gesendet.',
  'auth.rememberPassword': 'Passwort wieder eingefallen?',
  'auth.methods': 'Anmeldemethoden',
  'auth.or': 'Oder weiter mit',
  'auth.continueWith': 'Weiter mit {provider}',
  'auth.about': 'Über diese Anwendung',
  'auth.platform': 'KI-native Anwendungsplattform',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Zuverlässige Geschäftssysteme bauen',
  'auth.marketingDescription':
    'Geben Sie der KI ein flexibles Frontend-Framework, um jedes Erlebnis zu gestalten, während NocoBase die Daten, Berechtigungen und Governance darunter absichert.',
  'auth.frontend': 'KI-natives Frontend',
  'auth.frontendDescription':
    'Oberflächen frei auf einem flexiblen Framework gestalten.',
  'auth.foundation': 'NocoBase-Fundament',
  'auth.foundationDescription':
    'Zuverlässige Daten, Zugriffskontrolle und Governance.',
  'auth.extensible': 'Erweiterbar',
  'auth.extensibleDescription':
    'Passen Sie die Anwendung über Konfiguration, Erweiterungspunkte, Plugins oder das Übernehmen einzelner Quelldateien an.',
  'auth.marketingFooter': 'Freiheit oben. Verlässlichkeit unten.',
  'status.loading': 'Wird geladen',
  'status.refreshing': 'Wird aktualisiert',
  'status.loadingPage': 'Seite wird geladen',
  'status.denied': 'Zugriff verweigert',
  'status.pageFailed': 'Seite konnte nicht geladen werden',
  'status.retry': 'Erneut versuchen',
  'status.reloadPage': 'Seite neu laden',
  'status.retryFailedDescription':
    'Sie konnte weiterhin nicht geladen werden. Ein Neuladen der ganzen Seite kann helfen; nicht gespeicherte Änderungen auf dieser Seite gehen dabei möglicherweise verloren.',
  'navigation.brandHome': '{{title}}-Startseite',
  'routeOverlay.close': 'Schließen',
  'routeOverlay.discardTitle': 'Änderungen verwerfen?',
  'routeOverlay.discardDescription':
    'Ihre Änderungen wurden nicht gespeichert und gehen verloren.',
  'routeOverlay.keepEditing': 'Weiter bearbeiten',
  'routeOverlay.discard': 'Verwerfen',
  'status.deniedDescription': 'Sie haben keine Berechtigung für {{label}}.',
  'status.deniedPage': 'Sie haben keine Berechtigung, diese Seite zu öffnen.',
  'status.routeFailedDescription':
    'Route {{label}} aus {{packageName}} konnte nicht geladen werden.',
  shell: {
    basedOnTemplate: 'Basiert auf der Vorlage {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Mit KI entwickeln. Auf NocoBase aufbauen.',
  },
  home: {
    platform: 'Zuverlässige Geschäftssysteme mit AI + NocoBase bauen',
    title: 'Beschreiben Sie es, und Ihr Agent baut es',
    description:
      'Diese Anwendung wird im Gespräch mit Ihrem Coding-Agent entwickelt. Beschreiben Sie in einfachen Worten, was das Geschäft braucht, und er schreibt die Seiten, Datenmodelle, APIs und Geschäftsprozesse in diesem Projekt.',
    steps: {
      describe: {
        title: 'Bedarf beschreiben',
        description:
          'Sagen Sie, wer es nutzt, welche Daten es speichert und was passieren soll.',
      },
      build: {
        title: 'Den Agent bauen lassen',
        description:
          'Er liest dieses Projekt und seine integrierten Funktionen und schreibt dann den Code.',
      },
      review: {
        title: 'Prüfen und verfeinern',
        description:
          'Laden Sie die Seite neu, um es auszuprobieren, und bitten Sie auf dieselbe Weise um Änderungen.',
      },
    },
    example: {
      title: 'Probieren Sie eine Anfrage wie diese',
      text: 'Erstellen Sie eine Anwendung für Bestellungen.\n\nEine Bestellung hat eine Nummer, einen Artikel, einen Antragsteller, einen Betrag und einen Genehmigungsstatus. Antragsteller erstellen Bestellungen und sehen nur ihre eigenen; Prüfer sehen alle offenen Bestellungen und genehmigen oder lehnen sie ab.\nBenachrichtigen Sie den Antragsteller nach einer Entscheidung im Posteingang, mit einem Link zur Bestellung.',
      hint: 'Fügen Sie sie in Claude Code, Codex, Cursor oder einen anderen Coding-Agent ein, der in diesem Projekt geöffnet ist.',
    },
    capabilitiesTitle: 'Integrierte Funktionen',
    capabilitiesDescription:
      'Diese Funktionen sind sofort einsatzbereit, und Ihr Agent verwendet sie wieder, wenn er das Geschäft aufbaut.',
    prompt: {
      copy: 'Kopieren',
      copiedShort: 'Kopiert',
      copied: 'Prompt kopiert',
      copyFailed:
        'Kopieren nicht möglich. Markieren Sie den Text und kopieren Sie ihn manuell.',
    },
    capabilitiesDescriptionWithNotEnabled:
      'Diese Funktionen gehören zur Anwendung, und Ihr Agent verwendet sie beim Entwickeln wieder. Als „Nicht aktiviert“ markierte sind vorinstalliert: Öffnen Sie eine, um zu sehen, wie Sie sie aktivieren.',
    notEnabled: 'Nicht aktiviert',
    notEnabledLabel: '{{title}}, nicht aktiviert. Aktivierung anzeigen',
    capabilities: {
      approvals: {
        title: 'Genehmigungen',
        description:
          'Genehmigungen einreichen und bearbeiten, Vorgänge einsehen und versionierte Genehmigungsabläufe verwalten.',
      },
      auth: {
        title: 'Authentifizierung',
        description:
          'Anmeldung, Registrierung, Zurücksetzen des Passworts, Zwei-Faktor-Verifizierung und Single Sign-on des Unternehmens.',
      },
      authorization: {
        title: 'Berechtigungen',
        description:
          'Legen Sie fest, wer welche Seiten öffnet, welche Aktionen ausführt und welche Daten sieht.',
      },
      workflow: {
        title: 'Workflows',
        description:
          'Geschäftsdatensätze durch Phasen führen, mit Wartezeiten, Timeouts und Wiederholungen.',
      },
      scheduler: {
        title: 'Geplante Jobs',
        description:
          'Geschäftsabläufe nach Zeitplan ausführen und sehen, wann jeder Job als Nächstes läuft und wie er verlaufen ist.',
      },
      notification: {
        title: 'Benachrichtigungen',
        description:
          'Nachrichten bei Geschäftsereignissen über den Posteingang, E-Mail oder Chat-Bots senden.',
      },
      mail: {
        title: 'E-Mail',
        description:
          'Gmail-, Microsoft-365- oder IMAP-Postfächer anbinden, um Geschäfts-E-Mails zu lesen, zu beantworten und zu senden.',
      },
      file: {
        title: 'Dateispeicher',
        description:
          'Festlegen, wo Anhänge und hochgeladene Dateien gespeichert werden.',
      },
      agents: {
        title: 'KI-Agent',
        description:
          'Der integrierte Assistent für Gespräche, mit Skills, Modellauswahl und Nutzungserfassung.',
      },
      knowledge: {
        title: 'Wissensdatenbank',
        description:
          'Dokumente und Teamrichtlinien ordnen, nach Bedeutung durchsuchen und dem KI-Agent als Kontext bereitstellen.',
      },
      users: {
        title: 'Benutzer',
        description:
          'Mitglieder einladen sowie Konten und Abteilungen verwalten.',
      },
      apiKeys: {
        title: 'API-Schlüssel',
        description:
          'Schlüssel für Integrationen und Skripte ausstellen und jederzeit einsehen oder widerrufen.',
      },
      databaseExplorer: {
        title: 'Datenbank-Explorer',
        description:
          'Tabellen, Felder, Indizes und Constraints der Anwendungsdatenbanken schreibgeschützt durchsuchen.',
      },
      appearance: {
        title: 'Darstellung und Sprache',
        description:
          'Design, hellen oder dunklen Modus und Oberflächensprache wechseln.',
      },
    },
  },
  appearance: {
    title: 'Darstellung',
    mode: 'Farbschema',
    preset: 'Design',
    light: 'Hell',
    dark: 'Dunkel',
    system: 'System',
    themes: {
      default: 'Großzügig',
      compact: 'Kompakt',
    },
    saveFailed:
      'Ihre Einstellung konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.',
  },
  app: {
    title: 'NocoSupport',
  },
  actions: {
    done: 'Fertig',
    close: 'Schließen',
    save: 'Speichern',
    cancel: 'Abbrechen',
    confirm: 'Bestätigen',
    language: 'Sprache',
  },
  notices: {
    serverLocaleFallback:
      'Der Server unterstützt diese Sprache nicht, daher werden Servermeldungen auf Englisch angezeigt.',
    languageChangeFailed:
      'Die Sprache konnte nicht geändert werden. Bitte versuchen Sie es erneut.',
  },
  account: {
    signOutFailed: 'Abmelden nicht möglich. Bitte versuchen Sie es erneut.',
    openMenu: 'Kontomenü öffnen',
    fallback: 'Konto',
    signOut: 'Abmelden',
    signingOut: 'Wird abgemeldet…',
  },
  navigation: {
    resources: 'Ressourcen',
    home: 'Übersicht',
    open: 'Navigation öffnen',
    close: 'Navigation schließen',
    expand: 'Navigation ausklappen',
    collapse: 'Navigation einklappen',
    toggle: 'Navigation aus- oder einklappen',
    label: 'Anwendungsnavigation',
    description: 'Zu einer Seite dieser Anwendung wechseln.',
    breadcrumb: 'Brotkrumennavigation',
    breadcrumbMore: 'Zwischenebenen anzeigen',
    moreActions: 'Weitere Aktionen',
    back: 'Zurück',
    backTo: 'Zurück zu {{label}}',
  },
  dataTable: {
    noResults: 'Keine Ergebnisse.',
    sortAscending: 'Aufsteigend',
    sortDescending: 'Absteigend',
    sort: 'Sortieren',
    sortBy: 'Sortieren nach',
    filters: 'Filter',
    filtersApplied: 'Filter ({{count}})',
    selectPage: 'Alle auf dieser Seite auswählen',
    hideColumn: 'Ausblenden',
    view: 'Ansicht',
    toggleColumns: 'Spalten ein-/ausblenden',
    selectedCount: '{{selected}} von {{total}} Zeile(n) ausgewählt.',
    rowsPerPage: 'Zeilen pro Seite',
    pageOf: 'Seite {{page}} von {{pageCount}}',
    firstPage: 'Zur ersten Seite',
    previousPage: 'Zur vorherigen Seite',
    nextPage: 'Zur nächsten Seite',
    lastPage: 'Zur letzten Seite',
    filter: 'Filtern',
    conditionField: 'Feld',
    conditionOp: 'Bedingung',
    conditionValue: 'Wert',
    addCondition: 'Filter hinzufügen',
    removeCondition: '{{condition}} entfernen',
    ops: {
      eq: 'ist',
      ne: 'ist nicht',
      contains: 'enthält',
      gte: 'ist mindestens',
      lte: 'ist höchstens',
      empty: 'ist leer',
      notEmpty: 'ist nicht leer',
    },
    resizeColumn:
      'Ziehen, um die Breite zu ändern; Doppelklick passt sie dem Inhalt an',
  },
  datePicker: {
    placeholder: 'Datum auswählen',
    rangePlaceholder: 'Zeitraum auswählen',
    clear: 'Löschen',
  },
  'network.offline': 'Sie sind offline. Prüfen Sie Ihre Netzwerkverbindung.',
  'network.unstable':
    'Die Netzwerkverbindung ist instabil, daher können sich Seiten vorerst nicht automatisch aktualisieren. Verbindung wird wiederhergestellt…',
  'network.retry': 'Jetzt erneut versuchen',
  'network.showMore': 'Vollständigen Hinweis anzeigen',
  'network.showLess': 'Weniger anzeigen',
  'navigation.contentFailed': 'Diese Navigation konnte nicht geladen werden.',
};

export default system;
