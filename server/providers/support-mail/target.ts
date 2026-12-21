import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { isBlockedAddress } from '../support-webhooks/target.js';

export const MAIL_TARGET_BLOCKED = 'MAIL_SERVER_ADDRESS_BLOCKED';

// Opting in to a relay opens only RFC 1918 and ULA. Keep cloud infrastructure
// reserved even inside these ranges. BlockList also matches IPv4-mapped IPv6.
export const PRIVATE_RELAYS = [
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
  'fc00::/7',
] as const;
const relays = new BlockList();
for (const range of PRIVATE_RELAYS) {
  const [address, prefix] = range.split('/') as [string, string];
  relays.addSubnet(
    address,
    Number(prefix),
    isIP(address) === 6 ? 'ipv6' : 'ipv4',
  );
}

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

/** For saving a server only: Mail resolves and checks the address again for every connection it opens. */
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

/** An address refused here, or by Mail when it opened a connection. */
export function isBlockedMailTarget(error: unknown) {
  return (
    error instanceof Error &&
    'code' in error &&
    (error.code === MAIL_TARGET_BLOCKED ||
      error.code === 'MAIL_HOST_NOT_ALLOWED')
  );
}
