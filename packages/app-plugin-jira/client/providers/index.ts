import { lazy } from 'react';
import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { JiraMark } from '../components/mark.js';
import { JIRA_NS, JIRA_PLATFORM } from '../constants.js';
import { describeJiraIdentity } from '../identity.js';

/** Adds the Jira connection form to the Connections page. */
export class JiraFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-jira/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: JIRA_PLATFORM,
      title: { key: 'connection.title', ns: JIRA_NS },
      description: { key: 'connection.description', ns: JIRA_NS },
      // Loaded when the Connections page first shows it: no other page needs it.
      Form: lazy(() =>
        import('../components/connection-form.js').then((module) => ({
          default: module.JiraConnectionForm,
        })),
      ),
      // Its webhook's secrets sit with the webhook's address, in the section the form places.
      webhookInForm: true,
      icon: JiraMark,
      // What an application does with this connection: following issues, through issue tracking.
      purposes: ['issues'],
      // Jira calls them work items: its tag and its switch say so.
      purposeTitles: {
        issues: { key: 'purposes.issues', ns: JIRA_NS },
      },
      // What the capability the server side declares lets the application do, under its switch.
      capabilityDescriptions: {
        issues: { key: 'capabilities.issues', ns: JIRA_NS },
      },
      // The identity line on its card, from what the last test found.
      describeIdentity: describeJiraIdentity,
      defaultSettings: { site: '', email: '' },
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  JiraFormProvider,
];

export default serviceProviders;
