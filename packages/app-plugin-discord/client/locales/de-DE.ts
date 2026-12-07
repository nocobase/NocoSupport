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
  },
  setup: {
    create: 'Erstellen Sie eine Anwendung im Discord-Entwicklerportal:',
    portal: 'Discord-Entwicklerportal',
    token:
      'Wählen Sie auf der Seite „Bot“ „Reset Token“ und kopieren Sie das Bot-Token.',
    intent:
      'Aktivieren Sie auf derselben Seite unter „Privileged Gateway Intents“ den „Message Content Intent“, sonst liest der Bot keine Nachrichtentexte.',
    save: 'Token hier eintragen und speichern; beim Speichern wird es bei Discord geprüft.',
    invite:
      'Ist die Prüfung erfolgreich, fügen Sie den Bot über den Einladungslink unten einem Server hinzu.',
    roleId:
      'Für Rollen interner Mitglieder schalten Sie in den Discord-Einstellungen den Entwicklermodus ein und kopieren die ID per Rechtsklick auf die Rolle.',
  },
  form: {
    botToken: 'Bot-Token',
    botTokenHint: 'Wird verschlüsselt gespeichert und nie wieder angezeigt.',
    staffRoles: 'Rollen interner Mitglieder',
    staffRolesHint:
      'Rollen-IDs, durch Kommas getrennt. Wer eine dieser Rollen hat, gilt als internes Mitglied; bleibt das Feld leer, gelten alle als extern.',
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
