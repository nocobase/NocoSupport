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

import { DefaultStudioService } from '../services/studio.js';
import { studioToken } from '../tokens.js';

/** The implementation behind `studioToken`, with what only this plugin's provider uses. */
export const studioInternalToken: ServiceToken<DefaultStudioService> =
  createServiceToken<DefaultStudioService>(
    '@nocobase/app-plugin-nocobase-studio/internal',
  );

export class StudioProvider extends ServiceProvider<AppPluginApplication> {
  public readonly name: string = '@nocobase/app-plugin-nocobase-studio';

  public override register(): void {
    const { container } = this.app;
    container.singleton(
      studioInternalToken,
      (resolver) =>
        new DefaultStudioService({
          connections: () => resolver.resolve(connectionsToken),
          logger: resolver.resolve(loggingToken).getLogger('nocobase-studio'),
        }),
    );
    container.singleton(studioToken, (resolver) =>
      resolver.resolve(studioInternalToken),
    );
  }

  public override boot(): Promise<void> {
    const service = this.app.container.resolve(studioInternalToken);
    this.app.container
      .resolve(connectionPlatformsToken)
      .register(service.platform());
    this.app.container.resolve(issueTrackingToken).addTracker(service.tracker);
    return Promise.resolve();
  }
}
