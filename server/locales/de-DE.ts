// German server-side wording: in-app notification text and channel notification posts.
import type { AppServerResource } from './en-US.js';

const deDE: AppServerResource = {
  scheduler: {
    prune: {
      title: 'Übermittlungsbelege bereinigen',
      description:
        'Löscht abgelaufene Belege, die doppelte Übermittlungen verhindern.',
    },
    reminders: {
      title: 'Support-Erinnerungen',
      description:
        'Alle fünf Minuten: informiert je einmal die Zuständigen der Tickets über SLA-Warnungen und -Verletzungen, die Zuständigen der Aufgaben über solche, die innerhalb von 24 Stunden fällig sind, und die Zuständigen der Unternehmen über Leistungen, die innerhalb von 30 Tagen enden; versucht fehlgeschlagene Posteingangsbenachrichtigungen erneut und postet Tickets mit SLA-Verletzung und nicht zugewiesene Tickets in die Chatkanäle der Benachrichtigungsregeln.',
    },
    fileCleanup: {
      title: 'Anhänge bereinigen',
      description:
        'Stündlich: löscht hochgeladene Dateien, die innerhalb von 24 Stunden niemand angehängt hat, einschließlich der gespeicherten Objekte.',
    },
    knowledgeSync: {
      title: 'Synchronisierung externer Dokumente',
      description:
        'Stündlich: liest jede externe Dokumentquelle neu ein, deren tägliche oder wöchentliche Synchronisierung ansteht, und speichert ihre Seiten als Hilfeartikel.',
    },
  },
  accounts: {
    chatServiceAccount:
      'Sie können das Dienstkonto dieses Chatkanals nicht löschen. Der Kanal behält das Konto nach dem Trennen der Verbindung bei und verwendet es beim erneuten Verbinden wieder.',
  },
  // Why an approval attachment was refused, by the refusal's reason.
  approvalUpload: {
    FILE_TYPE_BLOCKED: 'Dateien dieses Typs können nicht hochgeladen werden.',
    FILE_TOO_LARGE: 'Eine Datei darf höchstens {{size}} MB groß sein.',
    FILE_TYPE_MISMATCH: 'Der Inhalt der Datei passt nicht zu ihrer Endung.',
  },
  mail: {
    providerUnavailable:
      'Der ausgewählte E-Mail-Anbieter ist nicht konfiguriert oder deaktiviert.',
  },
  inbox: {
    ticketReplyUndelivered: {
      title: 'Eine Antwort zu {{label}} hat den Kunden nicht erreicht',
      body: '{{title}}',
    },
    taskSyncFailed: {
      title: 'Eine Aufgabe hat die Verbindung zu ihrem Issue verloren',
      body: '{{title}}',
    },
    agentHandoff: {
      title: 'Ein Agent schlägt vor, dass Sie {{label}} übernehmen',
      body: '{{title}}',
    },
    knowledgeSyncFailed: {
      title:
        'Externe Dokumente aus {{label}} konnten nicht synchronisiert werden',
      body: '{{error}}',
    },
    approvalCommented: {
      title: '{{actor}} hat die Genehmigung {{label}} kommentiert',
      body: '{{excerpt}}',
    },
    channelGroupUnbound: {
      title:
        'Die Gruppe {{label}} wartet darauf, einem Unternehmen zugeordnet zu werden',
      body: 'Dort wurde der Bot erwähnt. Sobald die Gruppe zugeordnet ist, werden ihre Nachrichten zu Tickets.',
    },
    agentRunFailed: {
      title: 'Ein Agent konnte nicht an {{label}} arbeiten',
      body: '{{title}}',
    },
    ticketAssigned: {
      title: '{{actor}} hat Ihnen {{label}} zugewiesen',
      body: '{{title}}',
    },
    taskAssigned: {
      title: '{{actor}} hat Ihnen eine Aufgabe zugewiesen',
      body: '{{title}}',
    },
    taskMentioned: {
      title: '{{actor}} hat Sie in einem Aufgabenkommentar erwähnt',
      body: '{{title}}',
    },
    ticketCustomerMessage: {
      title: 'Neue Kundennachricht zu {{label}}',
      body: '{{customer}}: {{excerpt}}',
    },
    ticketCustomerSilent: {
      title: '{{label}}: seit {{days}} Tagen keine Antwort vom Kunden',
      body: '{{title}}',
    },
    ticketTaskCompleted: {
      title: '{{actor}} hat die Aufgabe „{{task}}“ zu {{label}} abgeschlossen',
      body: '{{title}}',
    },
    ticketSlaWarning: {
      title: '{{label}}: {{timer}} ist bald fällig',
      body: '{{title}}',
    },
    ticketSlaBreached: {
      title: '{{label}}: {{timer}} ist überfällig',
      body: '{{title}}',
    },
    timers: {
      firstResponse: 'Erste Antwort',
      nextResponse: 'Nächste Antwort',
      resolution: 'Lösung',
    },
    someone: 'Jemand',
  },
  channelNotifications: {
    events: {
      ticketCreated: 'Neues Ticket',
      ticketSlaBreached: 'SLA verletzt',
      ticketUnassigned: 'Nicht zugewiesen',
    },
    slaBreached: { content: '{{timer}} ist überfällig (fällig {{dueAt}})' },
    unassigned: {
      content:
        'Niemand hat es {{minutes}} Minuten nach der Erstellung übernommen',
    },
    timers: {
      firstResponse: 'Erste Antwort',
      nextResponse: 'Nächste Antwort',
      resolution: 'Lösung',
    },
    owner: 'Verantwortlich: {{name}}',
    open: 'Ticket öffnen',
    noOwner: 'Kein Verantwortlicher',
    unknownOwner: 'Unbekannt',
    test: {
      open: 'Einstellungen öffnen',
      title: 'Testbenachrichtigung',
      content: {
        ticketCreated: 'Neue Tickets werden hier gepostet.',
        ticketSlaBreached:
          'Tickets, die eine SLA-Frist überschreiten, werden hier gepostet.',
        ticketUnassigned:
          'Tickets, die {{minutes}} Minuten nach der Erstellung niemand übernommen hat, werden hier gepostet.',
      },
    },
  },
};

export default deDE;
