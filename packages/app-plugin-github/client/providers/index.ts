import { lazy } from 'react';
import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { GithubMark } from '../components/mark.js';
import { GITHUB_NS, GITHUB_PLATFORM } from '../constants.js';
import { describeGithubIdentity } from '../identity.js';

/** Adds the GitHub connection form to the Connections page. */
export class GithubFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-github/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: GITHUB_PLATFORM,
      title: { key: 'connection.title', ns: GITHUB_NS },
      description: { key: 'connection.description', ns: GITHUB_NS },
      // Loaded when the Connections page first shows it: no other page needs it.
      Form: lazy(() =>
        import('../components/connection-form.js').then((module) => ({
          default: module.GithubConnectionForm,
        })),
      ),
      // Its webhook's secrets sit with the webhook's address, in the section the form places.
      webhookInForm: true,
      icon: GithubMark,
      // What an application does with this connection: following issues and pull requests, through issue tracking,
      // and reading repositories through the read client.
      purposes: ['issues', 'pullRequests', 'code'],
      // What each capability the server side declares lets the application do, under its switch.
      capabilityDescriptions: {
        issues: { key: 'capabilities.issues', ns: GITHUB_NS },
        pullRequests: { key: 'capabilities.pullRequests', ns: GITHUB_NS },
        code: { key: 'capabilities.code', ns: GITHUB_NS },
      },
      // The identity line on its card, from what the last test found.
      describeIdentity: describeGithubIdentity,
      defaultSettings: {},
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  GithubFormProvider,
];

export default serviceProviders;
