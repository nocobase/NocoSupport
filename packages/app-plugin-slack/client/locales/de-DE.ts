import type { SlackResource } from './en-US.js';

const deDE: SlackResource = {
  messaging: {
    thread: 'Threads',
  },
  connection: {
    title: 'Slack',
    account: 'Bot',
    description:
      'Eine Slack-App im Socket Mode: Nutzer erwähnen den Bot in einem Kanal und schreiben im Thread ihrer Nachricht weiter.',
  },
  capabilities: {
    messaging:
      'Nachrichten empfangen, die den Bot erwähnen, und in ihrem Thread antworten.',
  },
  setup: {
    create:
      'Erstellen Sie eine App aus einem Manifest und fügen Sie dieses ein:',
    apps: 'Slack-Apps',
    appToken:
      'Erzeugen Sie unter Basic Information ein App-Level-Token mit dem Scope connections:write (beginnt mit xapp-).',
    install:
      'Installieren Sie die App im Workspace und kopieren Sie das Bot User OAuth Token (beginnt mit xoxb-).',
    save: 'Geben Sie beide Tokens hier ein und speichern Sie; beim Speichern werden sie bei Slack geprüft.',
    invite: 'Laden Sie den Bot in jeden Kanal ein, in dem er arbeiten soll.',
  },
  form: {
    botToken: 'Bot-Token',
    botTokenHint:
      'Das Bot User OAuth Token, xoxb-. Verschlüsselt gespeichert; es wird nicht wieder angezeigt.',
    appToken: 'App-Level-Token',
    appTokenHint:
      'Mit connections:write, xapp-. Verschlüsselt gespeichert; es wird nicht wieder angezeigt.',
    channels: 'Kanäle',
    channelsNone:
      'Noch in keinem Kanal. Laden Sie den Bot ein, indem Sie im Kanal /invite und seinen Namen eingeben, und speichern oder testen Sie dann die Verbindung.',
    channelsHint:
      'Wird beim Speichern oder Testen der Verbindung aktualisiert. Laden Sie den Bot ein, indem Sie im Kanal /invite und seinen Namen eingeben.',
  },
};

export default deDE;
