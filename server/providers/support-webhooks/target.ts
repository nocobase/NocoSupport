// Where a webhook may be sent. Whoever configures one chooses a URL this server then calls, so it must not become a way
// to reach what only the server can reach: the address is checked when the connection is made, against what the name
// resolves to at that moment, which a name changed after a check at save time cannot slip past.

import { isIP } from 'node:net';

import {
  guardedLookup,
  isBlockedAddress,
  isLocalhostName,
  TARGET_BLOCKED,
} from '@nocobase/app-plugin-connections/server';

export { guardedLookup, isBlockedAddress, isLocalhostName, TARGET_BLOCKED };

/** The hostname of a URL as an address, without the brackets of an IPv6 literal; null when it is a name. */
function literalAddress(hostname: string): string | null {
  const bare = hostname.replace(/^\[|\]$/gu, '');
  return isIP(bare) ? bare : null;
}

export type TargetProblem =
  'INVALID_URL' | 'HTTPS_REQUIRED' | typeof TARGET_BLOCKED;

/** What is wrong with a URL before any name is resolved; null when nothing is. */
export function targetProblem(
  value: string,
  allowPrivateTargets: boolean,
): TargetProblem | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'INVALID_URL';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    return 'INVALID_URL';
  if (url.username || url.password) return 'INVALID_URL';
  if (allowPrivateTargets) return null;
  if (url.protocol !== 'https:') return 'HTTPS_REQUIRED';
  const literal = literalAddress(url.hostname);
  if (literal && isBlockedAddress(literal)) return TARGET_BLOCKED;
  if (isLocalhostName(url.hostname)) return TARGET_BLOCKED;
  return null;
}
