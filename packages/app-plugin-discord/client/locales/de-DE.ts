import type { DiscordResource } from './en-US.js';

const deDE: DiscordResource = {
  messaging: {
    thread: 'Threads',
  },
  connection: {
    title: 'Discord',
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
  setup: {
    create:
      'Erstellen Sie im Discord-Entwicklerportal eine Anwendung, wählen Sie auf ihrer Seite „Bot“ „Reset Token“ und kopieren Sie das Token.',
    portal: 'Discord-Entwicklerportal',
    intent:
      'Aktivieren Sie auf derselben Seite den „Message Content Intent“, sonst kann der Bot keine Nachrichten lesen.',
    roles:
      'Optional: Schalten Sie in den Discord-Einstellungen den Entwicklermodus ein, kopieren Sie per Rechtsklick die ID einer Rolle und tragen Sie sie unten ein, mehrere durch Kommas getrennt; wer eine dieser Rollen hat, gilt als internes Mitglied.',
    save: 'Token unten eintragen und speichern; beim Speichern wird es bei Discord geprüft.',
    invite:
      'Fügen Sie den Bot über den Einladungslink unten einem oder mehreren Servern hinzu; die nötigen Berechtigungen sind bereits ausgewählt.',
    notifications:
      'Ist der Bot schon auf dem Server, erlauben Sie ihm in den Kanälen, in die er Benachrichtigungen postet, „Nachrichten senden“ und „Links einbetten“.',
  },
  form: {
    botToken: 'Bot-Token',
    staffRoles: 'IDs der Rollen interner Mitglieder',
    staffRolesInvalid: 'Eine Rollen-ID hat 17 bis 20 Ziffern',
    servers: 'Server',
    serversNone:
      'Noch auf keinem Server. Fügen Sie den Bot über den Einladungslink unten hinzu.',
    invite: 'Einladungslink',
  },
};

export default deDE;
