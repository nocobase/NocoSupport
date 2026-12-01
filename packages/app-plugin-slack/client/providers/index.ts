import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { SlackConnectionForm } from '../components/connection-form.js';
import { SLACK_NS, SLACK_PLATFORM } from '../constants.js';

/** Adds the Slack connection form to the Connections page. */
export class SlackFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-slack/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: SLACK_PLATFORM,
      title: { key: 'connection.title', ns: SLACK_NS },
      description: { key: 'connection.description', ns: SLACK_NS },
      Form: SlackConnectionForm,
      defaultSettings: {},
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  SlackFormProvider,
];

export default serviceProviders;
