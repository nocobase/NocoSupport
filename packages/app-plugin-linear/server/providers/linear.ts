import { connectionPlatformsToken } from '@nocobase/app-plugin-connections/server';
import { issueTrackingToken } from '@nocobase/app-plugin-issue-tracking/server';
import { loggingToken } from '@nocobase/app-server/logging';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  createServiceToken,
  ServiceProvider,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { LinearConfig } from '../config.js';
import { DefaultLinearService } from '../services/linear.js';
import { linearToken } from '../tokens.js';

/** The implementation behind `linearToken`, with what only this plugin's provider uses. */
export const linearInternalToken: ServiceToken<DefaultLinearService> =
  createServiceToken<DefaultLinearService>(
    '@nocobase/app-plugin-linear/internal',
  );

export class LinearProvider extends ServiceProvider<AppPluginApplication> {
  public readonly name: string = '@nocobase/app-plugin-linear';

  public override register(): void {
    const { container, config } = this.app;
    container.singleton(linearInternalToken, (resolver) => {
      const settings = config.get<LinearConfig>('linear') ?? {};
      return new DefaultLinearService({
        issueTracking: () => resolver.resolve(issueTrackingToken),
        ...(settings.apiUrl ? { apiUrl: settings.apiUrl } : {}),
        ...(settings.webUrl ? { webUrl: settings.webUrl } : {}),
        logger: resolver.resolve(loggingToken).getLogger('linear'),
      });
    });
    container.singleton(linearToken, (resolver) =>
      resolver.resolve(linearInternalToken),
    );
  }

  public override boot(): Promise<void> {
    const service = this.app.container.resolve(linearInternalToken);
    this.app.container
      .resolve(connectionPlatformsToken)
      .register(service.platform());
    this.app.container.resolve(issueTrackingToken).addTracker(service.tracker);
    return Promise.resolve();
  }
}
