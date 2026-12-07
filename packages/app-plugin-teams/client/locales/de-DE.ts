import type { TeamsResource } from './en-US.js';

const deDE: TeamsResource = {
  connection: {
    title: 'Microsoft Teams',
    description:
      'Ein Azure Bot in Microsoft Teams: Nutzer erwähnen ihn in einem Kanal und schreiben im Thread der Nachricht weiter.',
    account: 'Bot',
    tenant: 'Mandant {{id}}',
  },
  capabilities: {
    messaging:
      'Kanalnachrichten empfangen, die den Bot erwähnen, und in ihrem Thread antworten.',
  },
  setup: {
    create:
      'Erstellen Sie im Azure-Portal einen Azure Bot mit einem Mandanten:',
    portal: 'Azure-Portal',
    ids: 'Kopieren Sie auf seiner Seite „Konfiguration“ die Microsoft App ID und die App Tenant ID.',
    secret:
      'Fügen Sie unter „Kennwort verwalten“ einen geheimen Clientschlüssel hinzu und kopieren Sie seinen Wert.',
    channel: 'Fügen Sie auf der Seite „Kanäle“ Microsoft Teams hinzu.',
    endpoint:
      'Setzen Sie nach dem Speichern den Messaging-Endpunkt auf die Adresse dieser Anwendung, gefolgt von {{endpoint}}.',
    endpointLater: 'die nach dem Speichern angezeigte Adresse',
    save: 'Geben Sie sie hier ein und speichern Sie; „Testen“ meldet den Bot bei Microsoft an.',
  },
  form: {
    appId: 'Microsoft App ID',
    appIdHint: 'Die App-Registrierung des Azure Bots.',
    tenantId: 'Mandanten-ID',
    tenantIdHint:
      'Ihr Microsoft-Entra-Mandant: wo sich der Bot anmeldet und dessen Mitglieder, die keine Gäste sind, als Ihre eigenen Leute gelten.',
    guidInvalid:
      'Dies ist eine GUID, etwa 00000000-0000-0000-0000-000000000000',
    appSecret: 'Geheimer Clientschlüssel',
    appSecretHint: 'Wird verschlüsselt gespeichert und nie wieder angezeigt.',
    multiTenant: 'Dieser Bot wurde mehrinstanzenfähig erstellt',
    multiTenantHint:
      'Azure bietet dies für neue Bots nicht mehr an. Nur für einen vor August 2025 erstellten Bot einschalten.',
  },
};

export default deDE;
