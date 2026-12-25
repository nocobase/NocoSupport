import { BlockList, isIP } from 'node:net';

import type { Application } from '@nocobase/app-server/application';
import {
  type AppHttpMiddleware,
  defineHttpMiddleware,
  getClientAddress,
} from '@nocobase/app-server/router';
import type { Context } from 'hono';

import { parseRange, type SecurityConfig } from '../config/security.js';

/** One entry of `X-Forwarded-For` as an address, without the port some proxies add; null when it is not one. */
function forwardedAddress(entry: string): string | null {
  const value = entry.trim();
  const bare =
    /^\[([^\]]+)\](?::\d+)?$/u.exec(value)?.[1] ??
    /^(\d+\.\d+\.\d+\.\d+):\d+$/u.exec(value)?.[1] ??
    value;
  return isIP(bare) ? bare : null;
}

/**
 * Whom a request came from: the connection's own address, or, when that is a proxy trusted to say so, the last address
 * in `X-Forwarded-For` that is not one. What stands before it was written by the visitor and proves nothing.
 */
export function clientAddressOf(
  connection: string,
  forwardedFor: string | undefined,
  trusted: BlockList,
): string {
  const isTrusted = (address: string) =>
    trusted.check(address, isIP(address) === 4 ? 'ipv4' : 'ipv6');
  if (!isIP(connection) || !isTrusted(connection) || !forwardedFor)
    return connection;
  let found = connection;
  for (const entry of forwardedFor.split(',').reverse()) {
    const address = forwardedAddress(entry);
    if (!address) break;
    found = address;
    if (!isTrusted(address)) break;
  }
  return found;
}

/**
 * Application change: behind a reverse proxy every visitor has the proxy's address, so what counts by address (the
 * public web form, the help center's search, failed API keys) would count them all as one. With the proxies named in
 * `security.trustedProxies`, the visitor's own address stands where the framework reads it (`getClientAddress`).
 * Without them the forwarded header is never read, as anyone can send one.
 */
export function trustedProxyAddress(): AppHttpMiddleware<Application> {
  return defineHttpMiddleware({
    name: 'app/trusted-proxy-address',
    register(router, app) {
      const ranges = (
        app.config.get<SecurityConfig>('security')?.trustedProxies ?? []
      ).flatMap((range) => parseRange(range) ?? []);
      if (!ranges.length) return;
      const trusted = new BlockList();
      for (const { address, prefix, family } of ranges)
        trusted.addSubnet(address, prefix, family);
      router.use('*', async (context: Context, next) => {
        const connection = getClientAddress(context);
        if (connection)
          (context.env as { clientAddress?: string }).clientAddress =
            clientAddressOf(
              connection,
              context.req.header('x-forwarded-for'),
              trusted,
            );
        return next();
      });
    },
  });
}
