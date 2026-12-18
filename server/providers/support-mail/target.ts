import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { isBlockedAddress } from '../support-webhooks/target.js';

export const MAIL_TARGET_BLOCKED = 'MAIL_SERVER_ADDRESS_BLOCKED';

// Opting in to a relay opens only RFC 1918 and ULA. Keep cloud infrastructure
// reserved even inside these ranges. BlockList also matches IPv4-mapped IPv6.
const relays = new BlockList();
relays.addSubnet('10.0.0.0', 8);
relays.addSubnet('172.16.0.0', 12);
relays.addSubnet('192.168.0.0', 16);
relays.addSubnet('fc00::', 7, 'ipv6');

const reserved = new BlockList();
reserved.addAddress('168.63.129.16');
reserved.addSubnet('fd00:ec2::', 32, 'ipv6');
reserved.addSubnet('::', 96, 'ipv6');
reserved.addSubnet('64:ff9b:1::', 48, 'ipv6');

function allowed(address: string, allowPrivate: boolean) {
  const family = isIP(address) === 4 ? 'ipv4' : 'ipv6';
  if (reserved.check(address, family)) return false;
  return (
    !isBlockedAddress(address) ||
    (allowPrivate && relays.check(address, family))
  );
}

function blocked() {
  return Object.assign(new Error('Mail server address not allowed.'), {
    code: MAIL_TARGET_BLOCKED,
  });
}

/** Resolve afresh for every new socket. Never pass the name back to a transport for a second lookup. */
export async function resolveMailHost(
  host: string,
  allowPrivate: boolean,
): Promise<string> {
  if (/(^|\.)localhost\.?$/iu.test(host)) throw blocked();
  const addresses = isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true, order: 'ipv4first' });
  if (
    !addresses.length ||
    addresses.some(({ address }) => !allowed(address, allowPrivate))
  )
    throw blocked();
  return addresses[0].address;
}

export function isBlockedMailTarget(error: unknown) {
  return (
    error instanceof Error &&
    'code' in error &&
    error.code === MAIL_TARGET_BLOCKED
  );
}
