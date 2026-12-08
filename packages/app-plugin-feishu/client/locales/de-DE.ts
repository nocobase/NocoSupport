import type { FeishuResource } from './en-US.js';

const deDE: FeishuResource = {
  connection: {
    title: 'Lark / Feishu',
    account: 'Bot',
    description:
      'Der Bot einer Feishu- oder Lark-App: Nutzer erwähnen ihn in einer Gruppe oder eröffnen ein Thema in einer Themengruppe und schreiben im Thread weiter.',
    groups_one: '{{count}} Gruppe',
    groups_other: '{{count}} Gruppen',
  },
  capabilities: {
    messaging:
      'Gruppennachrichten empfangen, die den Bot erwähnen, und in ihrem Thread antworten.',
    notifications:
      'Benachrichtigungskarten in den Gruppen posten, in denen der Bot ist.',
  },
  setup: {
    create:
      'Lege in der Entwicklerkonsole eine eigene App an und füge die Bot-Funktion hinzu:',
    console: 'Entwicklerkonsole',
    permissions:
      'Füge unter Berechtigungen im:message.group_at_msg:readonly, im:message:send_as_bot, im:chat:readonly, im:message.group_msg, im:resource und im:message:readonly hinzu.',
    credentials:
      'Kopiere unter Zugangsdaten und Basisinformationen die App ID und das App Secret.',
    events:
      'Empfange unter Ereignisse und Callbacks die Ereignisse über eine dauerhafte Verbindung und füge im.message.receive_v1, im.chat.member.bot.added_v1, im.chat.member.bot.deleted_v1, im.chat.disbanded_v1 und im.chat.updated_v1 hinzu; veröffentliche dann eine Version.',
    save: 'App ID und App Secret hier eintragen und speichern; beim Speichern werden sie bei Feishu geprüft.',
  },
  form: {
    domain: 'Edition',
    domains: {
      feishu: 'Feishu',
      lark: 'Lark (international)',
    },
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretHint: 'Verschlüsselt gespeichert und nie wieder angezeigt.',
    longConnectionHint:
      'Ereignisse kommen über eine dauerhafte Verbindung, die dieser Server öffnet; eine öffentliche Adresse ist nicht nötig.',
    groups: 'Gruppen',
    groupsNone:
      'Noch in keiner Gruppe. Füge den Bot in den Gruppeneinstellungen unter Bots hinzu und speichere oder teste dann die Verbindung.',
    groupsHint:
      'Wird beim Speichern oder Testen der Verbindung aktualisiert. Füge den Bot in den Einstellungen einer Gruppe unter Bots hinzu.',
  },
};

export default deDE;
