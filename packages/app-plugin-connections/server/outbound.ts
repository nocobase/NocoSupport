// Requests to an address a person typed into a connection, such as a Jira site or a Studio server. Whoever configures
// a connection chooses where this server then sends its credentials, so the address must not become a way to reach
// what only the server can reach (its own network, a cloud metadata service), nor to carry the credentials elsewhere:
//
// - an address is `https:` with no user, password, query or fragment, and a host that is not a private address;
// - every request resolves the name again and refuses when any address it has is private, which a name changed after
//   the address was saved cannot slip past;
// - a redirect is never followed: it is answered as a failure, so a credential header never goes to another origin.
//
// `allowPrivateTargets` lifts the first two for development and tests, whose platforms run on this machine, and for a
// deployment whose platform is on its own network. It is the `connections` configuration section's, filled at boot.

import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import {
  request as httpRequest,
  type IncomingHttpHeaders,
  type IncomingMessage,
} from 'node:http';
import { request as httpsRequest } from 'node:https';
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

/** The `connections` configuration section. */
export interface ConnectionsConfig {
  /**
   * Lets connections reach plain HTTP and private addresses: for development and tests, or a platform on the
   * deployment's own network. Off by default.
   */
  readonly allowPrivateTargets?: boolean;
}

/** Whether connections may reach private addresses; set from the configuration when the plugin boots. */
export const outboundPolicy: { allowPrivateTargets: boolean } = {
  allowPrivateTargets: false,
};

/** Why an address typed into a connection is refused. */
export type OutboundProblem =
  | 'INVALID_URL'
  | 'HTTPS_REQUIRED'
  | 'URL_PARTS_NOT_ALLOWED'
  | 'TARGET_BLOCKED';

/** Whether an address is one a connection must not reach. IPv4-mapped IPv6 addresses count as their IPv4 address. */
export function isPrivateAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return true;
  return blocked.check(address, family === 4 ? 'ipv4' : 'ipv6');
}

/**
 * What is wrong with an address typed into a connection, before its name is resolved; null when nothing is. A request
 * made to it may add a path and a query; the address itself has neither query nor fragment, so nothing typed can cut
 * off or replace what a request adds.
 */
export function outboundProblem(
  value: string,
  allowPrivateTargets: boolean = outboundPolicy.allowPrivateTargets,
): OutboundProblem | null {
  return problemOf(value, allowPrivateTargets, true);
}

function problemOf(
  value: string,
  allowPrivateTargets: boolean,
  typed: boolean,
): OutboundProblem | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'INVALID_URL';
  }
  if (!url.hostname) return 'INVALID_URL';
  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    return 'INVALID_URL';
  // An empty `#` or `?` leaves `hash` and `search` empty, yet still cuts off what a request appends: the text decides.
  if (url.username || url.password || (typed && /[?#]/u.test(value)))
    return 'URL_PARTS_NOT_ALLOWED';
  if (allowPrivateTargets) return null;
  if (url.protocol !== 'https:') return 'HTTPS_REQUIRED';
  const bare = url.hostname.replace(/^\[|\]$/gu, '');
  if (isIP(bare) && isPrivateAddress(bare)) return 'TARGET_BLOCKED';
  if (url.hostname === 'localhost' || url.hostname.endsWith('.localhost'))
    return 'TARGET_BLOCKED';
  return null;
}

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number,
) => void;

function guardedLookup(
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
      addresses.some(({ address }) => isPrivateAddress(address))
    ) {
      callback(
        Object.assign(new Error('The connection target is not allowed.'), {
          code: 'TARGET_BLOCKED',
        }),
        [],
      );
      return;
    }
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
}

/** A request refused before it was sent, or a redirect it answered: callers treat it as the platform unreachable. */
export class OutboundRequestError extends Error {
  public constructor(public readonly code: OutboundProblem | 'REDIRECT') {
    super(`The connection request was refused: ${code}.`);
    this.name = 'OutboundRequestError';
  }
}

function responseHeaders(headers: IncomingHttpHeaders): Headers {
  const result = new Headers();
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value])
      result.append(name, item);
  }
  return result;
}

/**
 * `fetch` for a connection's platform, under the rules at the top of this file. It takes what `fetch` takes (a body
 * as text, bytes or `FormData`, a `signal`) and answers a `Response`; a refused address, a private address the name
 * resolves to and any redirect reject with `OutboundRequestError`, a network failure as `fetch` would.
 */
export async function connectionFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const allowPrivate = outboundPolicy.allowPrivateTargets;
  const problem = problemOf(input, allowPrivate, false);
  if (problem) throw new OutboundRequestError(problem);
  const url = new URL(input);
  // Encodes the body as `fetch` would, the boundary of a form included.
  const prepared = new Request(url, {
    method: init.method ?? 'GET',
    headers: init.headers,
    body: init.body,
  });
  const body =
    init.body === undefined || init.body === null
      ? undefined
      : Buffer.from(await prepared.arrayBuffer());
  const headers: Record<string, string> = {};
  prepared.headers.forEach((value, name) => {
    headers[name] = value;
  });
  if (body) headers['content-length'] = String(body.length);
  const signal = init.signal ?? undefined;
  signal?.throwIfAborted();
  const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    const outgoing = send(
      url,
      {
        method: prepared.method,
        headers,
        signal,
        ...(allowPrivate ? {} : { lookup: guardedLookup }),
      },
      resolve,
    );
    outgoing.on('error', reject);
    outgoing.end(body);
  });
  const status = response.statusCode ?? 0;
  if (status >= 300 && status < 400) {
    response.resume();
    throw new OutboundRequestError('REDIRECT');
  }
  const chunks: Buffer[] = [];
  for await (const chunk of response) chunks.push(chunk as Buffer);
  const payload = Buffer.concat(chunks);
  return new Response(
    status === 204 || status === 205 || status === 304 ? null : payload,
    {
      status,
      statusText: response.statusMessage,
      headers: responseHeaders(response.headers),
    },
  );
}
