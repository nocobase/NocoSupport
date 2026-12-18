import { lazy } from 'react';
import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { TeamsMark } from '../components/mark.js';
import { TEAMS_NS, TEAMS_PLATFORM } from '../constants.js';
import { describeTeamsIdentity } from '../identity.js';

/** Adds the Teams connection form to the Connections page. */
export class TeamsFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-teams/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: TEAMS_PLATFORM,
      title: { key: 'connection.title', ns: TEAMS_NS },
      description: { key: 'connection.description', ns: TEAMS_NS },
      // Loaded when the Connections page first shows it: no other page needs it.
      Form: lazy(() =>
        import('../components/connection-form.js').then((module) => ({
          default: module.TeamsConnectionForm,
        })),
      ),
      icon: TeamsMark,
      // What an application does with this connection: two-way chat, through messaging.
      purposes: ['messaging'],
      // What the one capability the server side declares lets the application do, under its switch.
      capabilityDescriptions: {
        messaging: { key: 'capabilities.messaging', ns: TEAMS_NS },
      },
      account: { key: 'connection.account', ns: TEAMS_NS },
      // The identity line on its card, from what the last test found.
      describeIdentity: describeTeamsIdentity,
      defaultSettings: { appId: '', tenantId: '', multiTenant: false },
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  TeamsFormProvider,
];

export default serviceProviders;
