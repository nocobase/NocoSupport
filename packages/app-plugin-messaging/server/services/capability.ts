import {
  connectionPlatformsToken,
  connectionsToken,
  hasCapability,
} from '@nocobase/app-plugin-connections/server/tokens';
import type { ServiceResolver } from '@nocobase/service-provider';

import { MESSAGING_CAPABILITY } from '../channel.js';
import type { MessagingSwitch } from './messaging.js';

/**
 * Reads the `messaging` switch from the connection as saved now. Only a connection whose platform declares the
 * capability can have it off: a platform that declares none, a connection that does not exist, and an application
 * without connections are never switched off.
 */
export function connectionMessagingSwitch(
  resolver: ServiceResolver,
): MessagingSwitch {
  return async (connectionId) => {
    if (
      !resolver.has(connectionsToken) ||
      !resolver.has(connectionPlatformsToken)
    )
      return false;
    const record = await resolver.resolve(connectionsToken).get(connectionId);
    if (!record) return false;
    const declared = resolver
      .resolve(connectionPlatformsToken)
      .get(record.platform)
      ?.capabilities?.some(
        (capability) => capability.id === MESSAGING_CAPABILITY,
      );
    return Boolean(declared) && !hasCapability(record, MESSAGING_CAPABILITY);
  };
}
