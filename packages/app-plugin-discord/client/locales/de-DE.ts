import type { DiscordResource } from './en-US.js';

const deDE: DiscordResource = {
  messaging: {
    thread: 'Threads',
  },
  connection: {
    title: 'Discord-Bot',
    account: 'Bot',
    description:
      'Ein Discord-Bot: Nutzer erwähnen ihn in einem Kanal und schreiben in dem Thread weiter, den er öffnet.',
    servers_one: '{{count}} Server',
    servers_other: '{{count}} Server',
  },
  capabilities: {
    messaging:
      'Nachrichten empfangen, die den Bot erwähnen, und in ihrem Thread antworten.',
    notifications: 'Benachrichtigungen in den Kanälen des Servers posten.',
  },
  webhook: {
    title: 'Discord Webhook',
    account: 'Webhook',
    description:
      'Der Webhook eines Discord-Kanals: Benachrichtigungen erscheinen in diesem Kanal.',
    url: 'Webhook-URL',
    setup: {
      open: 'Öffnen Sie in Discord beim Kanal „Kanal bearbeiten › Integrationen › Webhooks“.',
      create: 'Wählen Sie „Neuer Webhook“ und dann „Webhook-URL kopieren“.',
      save: 'URL hier einfügen und speichern; beim Speichern wird sie bei Discord geprüft.',
    },
  },
  setup: {
    create: "Erstellen Sie im Discord-Entwicklerportal eine Anwendung, wählen Sie auf ihrer Seite „Bot“ „Reset Token“ und kopieren Sie das Token.",
    portal: "Discord-Entwicklerportal",
    intent: "Aktivieren Sie auf derselben Seite den „Message Content Intent“, sonst kann der Bot keine Nachrichten lesen.",
    save: "Token unten eintragen und speichern; beim Speichern wird es bei Discord geprüft.",
    invite: "Fügen Sie den Bot über den Einladungslink unten einem Server hinzu.",
    notifications: "Ist der Bot schon auf dem Server, erlauben Sie ihm in den Kanälen, in die er Benachrichtigungen postet, „Nachrichten senden“ und „Links einbetten“.",
  },
  form: {
    botToken: 'Bot-Token',
    botTokenHint: 'Wird verschlüsselt gespeichert und nie wieder angezeigt.',
    staffRoles: 'Rollen interner Mitglieder',
    staffRolesHint: "Rollen-IDs, durch Kommas getrennt. Wer eine dieser Rollen hat, gilt als internes Mitglied; bleibt das Feld leer, gelten alle als extern. Die ID einer Rolle kopieren Sie per Rechtsklick auf die Rolle, nachdem Sie in den Discord-Einstellungen den Entwicklermodus eingeschaltet haben.",
    staffRolesInvalid: 'Eine Rollen-ID hat 17 bis 20 Ziffern',
    servers: 'Server',
    serversNone:
      'Noch auf keinem Server. Fügen Sie den Bot über den Einladungslink unten hinzu.',
    serversHint:
      'Wird beim Speichern oder Testen der Verbindung aktualisiert. Fügen Sie den Bot über den Einladungslink einem Server hinzu; die nötigen Berechtigungen sind bereits ausgewählt.',
    invite: 'Einladungslink',
    inviteHint:
      'Fügen Sie den Bot über diesen Link einem Server hinzu; die nötigen Berechtigungen sind bereits ausgewählt. Der Bot kann beliebig vielen Servern angehören.',
  },
};

export default deDE;
