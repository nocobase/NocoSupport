import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  connection: {
    title: 'Microsoft Teams',
    description:
      'An Azure Bot in Microsoft Teams: people mention it in a channel and talk in the message’s thread.',
    account: 'Bot',
    tenant: 'tenant {{id}}',
  },
  capabilities: {
    messaging:
      'Receive channel messages that mention the bot, and reply in their thread.',
  },
  setup: {
    create: 'Create an Azure Bot, single-tenant, in the Azure portal:',
    portal: 'Azure portal',
    ids: 'From its Configuration page, copy the Microsoft App ID and the App Tenant ID.',
    secret: 'Under Manage Password, add a client secret and copy its value.',
    channel: 'On the Channels page, add Microsoft Teams.',
    endpoint:
      'Once saved, set the messaging endpoint to this application’s address followed by {{endpoint}}.',
    endpointLater: 'the address shown after saving',
    save: 'Enter them here and save; Test signs the bot in with Microsoft.',
  },
  form: {
    appId: 'Microsoft App ID',
    appIdHint: 'The Azure Bot’s app registration.',
    tenantId: 'Tenant ID',
    tenantIdHint:
      'Your Microsoft Entra tenant: where the bot signs in, and whose members who are not guests count as your own people.',
    guidInvalid: 'This is a GUID, such as 00000000-0000-0000-0000-000000000000',
    appSecret: 'Client secret',
    appSecretHint: 'Kept sealed; it is never shown again.',
    multiTenant: 'This bot was created as multi-tenant',
    multiTenantHint:
      'Azure no longer offers this for new bots. Turn it on only for one made before August 2025.',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type TeamsResource = LocaleResource<typeof enUS>;

export default enUS;
