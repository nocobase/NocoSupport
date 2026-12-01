import { loggingToken } from '@nocobase/app-server/logging';
import { databaseManagerToken, type DatabaseManager } from '@nocobase/db';
import { ServiceContainer } from '@nocobase/service-provider';
import { describe, expect, it } from 'vitest';

import { MessagingProvider } from '../../server/providers/messaging.js';
import { DefaultMessagingService } from '../../server/services/messaging.js';
import { messagingToken } from '../../server/tokens.js';

describe('@nocobase/app-plugin-messaging', () => {
  it('registers its service as a lazy singleton', () => {
    const container = new ServiceContainer();
    container.instance(databaseManagerToken, {} as DatabaseManager);
    container.instance(loggingToken, {
      getLogger: () => ({ warn: () => undefined }),
    } as never);
    const provider = new MessagingProvider({ container });

    expect(provider.name).toBe('@nocobase/app-plugin-messaging');
    expect(container.resolveIfCreated(messagingToken)).toBeUndefined();

    provider.register();

    const service = container.resolve(messagingToken);
    expect(service).toBeInstanceOf(DefaultMessagingService);
    expect(container.resolve(messagingToken)).toBe(service);
  });
});
