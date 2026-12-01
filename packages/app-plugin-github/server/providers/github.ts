import {
  connectionPlatformsToken,
  connectionsToken,
} from '@nocobase/app-plugin-connections/server';
import { issueTrackingToken } from '@nocobase/app-plugin-issue-tracking/server';
import { loggingToken } from '@nocobase/app-server/logging';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  createServiceToken,
  ServiceProvider,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { GithubConfig } from '../config.js';
import { DefaultGithubService } from '../services/github.js';
import { githubToken } from '../tokens.js';

/** The implementation behind `githubToken`, with what only this plugin's provider uses. */
export const githubInternalToken: ServiceToken<DefaultGithubService> =
  createServiceToken<DefaultGithubService>(
    '@nocobase/app-plugin-github/internal',
  );

export class GithubProvider extends ServiceProvider<AppPluginApplication> {
  public readonly name: string = '@nocobase/app-plugin-github';

  public override register(): void {
    const { container, config } = this.app;
    container.singleton(githubInternalToken, (resolver) => {
      const settings = config.get<GithubConfig>('github') ?? {};
      return new DefaultGithubService({
        connections: () => resolver.resolve(connectionsToken),
        issueTracking: () => resolver.resolve(issueTrackingToken),
        ...(settings.apiUrl ? { apiUrl: settings.apiUrl } : {}),
        ...(settings.webUrl ? { webUrl: settings.webUrl } : {}),
        logger: resolver.resolve(loggingToken).getLogger('github'),
      });
    });
    container.singleton(githubToken, (resolver) =>
      resolver.resolve(githubInternalToken),
    );
  }

  public override boot(): Promise<void> {
    const service = this.app.container.resolve(githubInternalToken);
    this.app.container
      .resolve(connectionPlatformsToken)
      .register(service.platform());
    this.app.container.resolve(issueTrackingToken).addTracker(service.tracker);
    return Promise.resolve();
  }
}
