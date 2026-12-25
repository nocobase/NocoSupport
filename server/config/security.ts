import { isIP } from 'node:net';

import {
  defineAppConfig,
  envStrings,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

export interface SecurityConfig {
  // Which sites may embed the application in a frame; empty leaves it unrestricted. See server/support/security-headers.ts.
  frameAncestors: string[];
  // The reverse proxies whose X-Forwarded-For is believed, as addresses or CIDR ranges; empty believes none. See
  // server/support/client-address.ts.
  trustedProxies: string[];
}

/** An address or a CIDR range, as `security.trustedProxies` takes them; null for anything else. */
export function parseRange(
  value: unknown,
): { address: string; prefix: number; family: 'ipv4' | 'ipv6' } | null {
  if (typeof value !== 'string') return null;
  const [address, size, ...rest] = value.trim().split('/');
  const version = isIP(address);
  if (!version || rest.length) return null;
  const most = version === 4 ? 32 : 128;
  if (size !== undefined && !/^\d{1,3}$/u.test(size)) return null;
  const prefix = size === undefined ? most : Number(size);
  if (prefix > most) return null;
  return { address, prefix, family: version === 4 ? 'ipv4' : 'ipv6' };
}

function isFrameSource(source: unknown): boolean {
  if (source === 'self' || source === "'self'") return true;
  if (
    typeof source !== 'string' ||
    !/^https?:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(source)
  )
    return false;
  return URL.canParse(source);
}

const security: AppConfigFactory<SecurityConfig> =
  defineAppConfig<SecurityConfig>({
    defaults: { frameAncestors: [], trustedProxies: [] },
    env: {
      TRUSTED_PROXIES: envStrings('trustedProxies', ',', {
        description:
          'Addresses or CIDR ranges of the reverse proxies whose X-Forwarded-For names the visitor.',
        // An empty default counts as none, which would make Studio refuse to deploy without it.
        required: false,
      }),
    },
    validate({ frameAncestors, trustedProxies }, context) {
      if (
        trustedProxies != null &&
        (!Array.isArray(trustedProxies) || !trustedProxies.every(parseRange))
      )
        context.error(
          'trustedProxies',
          'Use a list of addresses or CIDR ranges.',
        );
      if (frameAncestors == null) return;
      if (
        !Array.isArray(frameAncestors) ||
        !frameAncestors.every(isFrameSource)
      )
        context.error(
          'frameAncestors',
          'Use a list of HTTP(S) origins or self.',
        );
    },
  });

export default security;
