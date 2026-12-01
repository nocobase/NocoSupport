import type { DiscordResource } from './en-US.js';

const deDE: DiscordResource = {
  connection: {
    title: 'Discord',
    description:
      'Ein Discord-Bot: Kunden erwähnen ihn in einem Kanal und schreiben in dem Thread weiter, den er öffnet.',
  },
  setup: {
    create: 'Erstellen Sie eine Anwendung im Discord-Entwicklerportal:',
    portal: 'Discord-Entwicklerportal',
    token:
      'Wählen Sie auf der Seite „Bot“ „Reset Token“ und kopieren Sie das Bot-Token.',
    intent:
      'Aktivieren Sie auf derselben Seite unter „Privileged Gateway Intents“ den „Message Content Intent“, sonst liest der Bot keine Nachrichtentexte.',
    save: 'Geben Sie das Token hier ein und speichern Sie; „Testen“ prüft es bei Discord.',
    invite:
      'Nach dem Speichern und Testen öffnen Sie den Einladungslink unten, um den Bot einem Server hinzuzufügen.',
  },
  form: {
    botToken: 'Bot-Token',
    botTokenHint: 'Wird verschlüsselt gespeichert und nie wieder angezeigt.',
    staffRoles: 'Rollen Ihrer Kolleginnen und Kollegen',
    staffRolesHint:
      'Rollen-IDs, durch Kommas getrennt. Wer eine dieser Rollen hat, zählt zu Ihren eigenen Leuten; leer zählen alle als Kunde. Um eine ID zu kopieren, aktivieren Sie in Discord den Entwicklermodus und klicken Sie mit der rechten Maustaste auf die Rolle.',
    staffRolesInvalid: 'Eine Rollen-ID hat 17 bis 20 Ziffern',
    invite: 'Einladungslink',
    inviteHint:
      'Fügt den Bot mit den nötigen Berechtigungen einem Server hinzu. Der Bot kann in beliebig vielen Servern sein.',
  },
};

export default deDE;
