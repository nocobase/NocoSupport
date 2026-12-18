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
  // NAT64 (well-known and local-use), discard-only, 6to4, unique local, link-local, the deprecated site-local and
  // multicast: each can lead back into a private network.
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['100::', 64],
  ['2002::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['fec0::', 10],
  ['ff00::', 8],
] as const)
  blocked.addSubnet(address, prefix, 'ipv6');

// IPv4-mapped IPv6 addresses (`::ffff:0:0/96`), refused whatever IPv4 address they carry: a name answering one is not
// a public IPv6 host. Kept apart because a BlockList also checks every IPv4 address against its IPv6 rules as the mapped
// form, so this rule in `blocked` would refuse all of IPv4.
const mapped = new BlockList();
mapped.addSubnet('::ffff:0:0', 96, 'ipv6');

export const TARGET_BLOCKED = 'TARGET_BLOCKED';

/** Whether an address is one this server must not call. Every IPv4-mapped IPv6 address is one. */
export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return true;
  if (family === 6 && mapped.check(address, 'ipv6')) return true;
  return blocked.check(address, family === 4 ? 'ipv4' : 'ipv6');
}

/**
 * Whether a hostname is `localhost` or a name below it, with or without the trailing dot of a fully qualified name
 * (`localhost.`), in any case.
 */
export function isLocalhostName(hostname: string): boolean {
  const name = hostname.toLowerCase().replace(/\.+$/u, '');
  return name === 'localhost' || name.endsWith('.localhost');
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
  if (isLocalhostName(url.hostname)) return TARGET_BLOCKED;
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
