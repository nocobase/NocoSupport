import { lazy } from 'react';
import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { StudioMark } from '../components/mark.js';
import { STUDIO_NS, STUDIO_PLATFORM } from '../constants.js';
import { describeStudioIdentity } from '../identity.js';

/** Adds the NocoBase Studio connection form to the Connections page. */
export class StudioFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-nocobase-studio/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: STUDIO_PLATFORM,
      title: { key: 'connection.title', ns: STUDIO_NS },
      description: { key: 'connection.description', ns: STUDIO_NS },
      // Loaded when the Connections page first shows it: no other page needs it.
      Form: lazy(() =>
        import('../components/connection-form.js').then((module) => ({
          default: module.StudioConnectionForm,
        })),
      ),
      icon: StudioMark,
      // What an application does with this connection: following issues, through issue tracking.
      purposes: ['issues'],
      // What the capability the server side declares lets the application do, under its switch.
      capabilityDescriptions: {
        issues: { key: 'capabilities.issues', ns: STUDIO_NS },
      },
      // The identity line on its card, from what the last test found.
      describeIdentity: describeStudioIdentity,
      defaultSettings: { server: '', defaultOwner: null },
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  StudioFormProvider,
];

export default serviceProviders;
