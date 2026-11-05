// Where a webhook may be sent. Whoever configures one chooses a URL this server then calls, so it must not become a way
// to reach what only the server can reach: the address is checked when the connection is made, against what the name
// resolves to at that moment, which a name changed after a check at save time cannot slip past.

import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { BlockList, isIP } from 'node:net';

const blocked = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const)
  blocked.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const)
  blocked.addSubnet(address, prefix, 'ipv6');

export const TARGET_BLOCKED = 'TARGET_BLOCKED';

/** Whether an address is one this server must not call. IPv4-mapped IPv6 addresses count as their IPv4 address. */
export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return true;
  return blocked.check(address, family === 4 ? 'ipv4' : 'ipv6');
}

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
  if (url.hostname === 'localhost' || url.hostname.endsWith('.localhost'))
    return TARGET_BLOCKED;
  return null;
}

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number,
) => void;

/** `lookup` for a request: resolves as usual, and refuses when any address the name has is one not to call. */
export function guardedLookup(
  hostname: string,
  options: { readonly all?: boolean },
  callback: LookupCallback,
): void {
  dnsLookup(hostname, { all: true }, (error, addresses) => {
    if (error) {
      callback(error, []);
      return;
    }
    if (
      !addresses.length ||
      addresses.some(({ address }) => isBlockedAddress(address))
    ) {
      callback(
        Object.assign(new Error('The webhook target is not allowed.'), {
          code: TARGET_BLOCKED,
        }),
        [],
      );
      return;
    }
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
}
