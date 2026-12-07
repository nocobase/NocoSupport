import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { JiraConnectionForm } from '../components/connection-form.js';
import { JiraMark } from '../components/mark.js';
import { JIRA_NS, JIRA_PLATFORM } from '../constants.js';

/** Adds the Jira connection form to the Connections page. */
export class JiraFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-jira/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: JIRA_PLATFORM,
      title: { key: 'connection.title', ns: JIRA_NS },
      description: { key: 'connection.description', ns: JIRA_NS },
      Form: JiraConnectionForm,
      // Its webhook's secrets sit with the webhook's address, in the section the form places.
      webhookInForm: true,
      icon: JiraMark,
      // What an application does with this connection: following issues, through issue tracking.
      purposes: ['issues'],
      defaultSettings: { site: '', email: '' },
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  JiraFormProvider,
];

export default serviceProviders;
