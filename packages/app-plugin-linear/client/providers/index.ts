import { lazy } from 'react';
import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { LinearMark } from '../components/mark.js';
import { LINEAR_NS, LINEAR_PLATFORM } from '../constants.js';
import { describeLinearIdentity } from '../identity.js';

/** Adds the Linear connection form to the Connections page. */
export class LinearFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-linear/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: LINEAR_PLATFORM,
      title: { key: 'connection.title', ns: LINEAR_NS },
      description: { key: 'connection.description', ns: LINEAR_NS },
      // Loaded when the Connections page first shows it: no other page needs it.
      Form: lazy(() =>
        import('../components/connection-form.js').then((module) => ({
          default: module.LinearConnectionForm,
        })),
      ),
      // Its webhook's secrets sit with the webhook's address, in the section the form places.
      webhookInForm: true,
      icon: LinearMark,
      // What an application does with this connection: following issues, through issue tracking.
      purposes: ['issues'],
      // What the capability the server side declares lets the application do, under its switch.
      capabilityDescriptions: {
        issues: { key: 'capabilities.issues', ns: LINEAR_NS },
      },
      // The identity line on its card, from what the last test found.
      describeIdentity: describeLinearIdentity,
      defaultSettings: {},
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  LinearFormProvider,
];

export default serviceProviders;
