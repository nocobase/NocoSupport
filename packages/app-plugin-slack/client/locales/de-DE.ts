import type { SlackResource } from './en-US.js';

const deDE: SlackResource = {
  connection: {
    title: 'Slack',
    description:
      'Eine Slack-App im Socket Mode: Kunden erwähnen den Bot in einem Kanal und schreiben im Thread ihrer Nachricht weiter.',
  },
  setup: {
    create:
      'Erstellen Sie eine App aus einem Manifest und fügen Sie dieses ein:',
    apps: 'Slack-Apps',
    appToken:
      'Erzeugen Sie unter Basic Information ein App-Level-Token mit dem Scope connections:write (beginnt mit xapp-).',
    install:
      'Installieren Sie die App im Workspace und kopieren Sie das Bot User OAuth Token (beginnt mit xoxb-).',
    save: 'Geben Sie beide Tokens hier ein und speichern Sie; Testen prüft sie bei Slack.',
    invite:
      'Laden Sie den Bot in jeden Kanal ein, in dem Kunden Sie erreichen sollen.',
  },
  form: {
    botToken: 'Bot-Token',
    botTokenHint:
      'Das Bot User OAuth Token, xoxb-. Verschlüsselt gespeichert; es wird nicht wieder angezeigt.',
    appToken: 'App-Level-Token',
    appTokenHint:
      'Mit connections:write, xapp-. Verschlüsselt gespeichert; es wird nicht wieder angezeigt.',
    workspace: 'Workspace: {{name}}',
  },
};

export default deDE;
