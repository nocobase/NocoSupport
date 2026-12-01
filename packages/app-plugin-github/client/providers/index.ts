import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { GithubConnectionForm } from '../components/connection-form.js';
import { GITHUB_NS, GITHUB_PLATFORM } from '../constants.js';

/** Adds the GitHub connection form to the Connections page. */
export class GithubFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-github/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: GITHUB_PLATFORM,
      title: { key: 'connection.title', ns: GITHUB_NS },
      description: { key: 'connection.description', ns: GITHUB_NS },
      Form: GithubConnectionForm,
      defaultSettings: {},
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  GithubFormProvider,
];

export default serviceProviders;
