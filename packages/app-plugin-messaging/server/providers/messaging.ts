import { jobExecutorServiceToken } from '@nocobase/app-server/jobs';
import { loggingToken } from '@nocobase/app-server/logging';
import { databaseManagerToken } from '@nocobase/db';
import {
  ServiceProvider,
  type ServiceContainer,
  type ServiceToken,
} from '@nocobase/service-provider';

import { connectionMessagingSwitch } from '../services/capability.js';
import { DefaultMessagingService } from '../services/messaging.js';
import { messagingToken } from '../tokens.js';

export interface MessagingProviderApplication {
  readonly container: ServiceContainer;
}

/** How often every channel handles what arrived and sends what is owed, besides right after a message arrives. */
export const MESSAGING_DRAIN_EVERY_MS = 5_000;
const PRUNE_EVERY_MS = 60 * 60_000;

type Jobs =
  typeof jobExecutorServiceToken extends ServiceToken<infer T> ? T : never;
type Schedule = ReturnType<Jobs['getScheduleExecutor']>;

export class MessagingProvider extends ServiceProvider<MessagingProviderApplication> {
  public readonly name: string = '@nocobase/app-plugin-messaging';
  private schedule?: Schedule;

  public override register(): void {
    this.app.container.singleton(
      messagingToken,
      (resolver) =>
        new DefaultMessagingService(
          resolver.resolve(databaseManagerToken),
          resolver.resolve(loggingToken).getLogger('messaging'),
          connectionMessagingSwitch(resolver),
        ),
    );
  }

  public override async start(): Promise<void> {
    const service = this.app.container.resolve(messagingToken);
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app-plugin-messaging');
    await this.schedule.addJob({
      name: 'drain',
      options: { every: MESSAGING_DRAIN_EVERY_MS },
      payload: {},
      execute: () => service.drain(),
    });
    await this.schedule.addJob({
      name: 'prune',
      options: { every: PRUNE_EVERY_MS },
      payload: {},
      execute: () => service.prune(),
    });
    await this.schedule.setup();
  }

  public override async shutdown(): Promise<void> {
    await this.schedule?.shutdown();
    // What arrived or is owed by now goes before the process stops, as far as it can.
    await this.app.container.resolveIfCreated(messagingToken)?.drain();
  }
}
