// Requests to an address a person typed into a connection, such as a Jira site or a Studio server. Whoever configures
// a connection chooses where this server then sends its credentials, so the address must not become a way to reach
// what only the server can reach (its own network, a cloud metadata service), nor to carry the credentials elsewhere:
//
// - an address is `https:` with no user, password, query or fragment, and a host that is not a private address;
// - every request resolves the name again and refuses when any address it has is private, which a name changed after
//   the address was saved cannot slip past;
// - an answer is read up to `MAX_RESPONSE_BYTES`, so a platform cannot fill this process's memory;
// - a redirect is never followed: it is answered as a failure, so a credential header never goes to another origin.
//
// `allowPrivateTargets` lifts the first two for development and tests, whose platforms run on this machine, and for a
// deployment whose platform is on its own network. It is the `connections` configuration section's, filled at boot.

import {
  request as httpRequest,
  type IncomingHttpHeaders,
  type IncomingMessage,
} from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';

import {
  guardedLookup,
  isBlockedAddress,
  isLocalhostName,
} from './addresses.js';

/** The most an answer may hold: a platform's JSON is far smaller, and what is read is held in memory. */
export const MAX_RESPONSE_BYTES: number = 10 * 1024 * 1024;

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
  if (isIP(bare) && isBlockedAddress(bare)) return 'TARGET_BLOCKED';
  if (isLocalhostName(url.hostname)) return 'TARGET_BLOCKED';
  return null;
}

/** A request refused before it was sent, a redirect it answered, or an answer too large to read: callers treat it as the platform unreachable. */
export class OutboundRequestError extends Error {
  public constructor(public readonly code: OutboundProblem | 'REDIRECT' | 'RESPONSE_TOO_LARGE',
  ) {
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
        // A fresh connection for every request: a pooled socket would skip the lookup guard.
        agent: false,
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
  let size = 0;
  for await (const chunk of response) {
    size += (chunk as Buffer).length;
    // Leaving the loop destroys the response, and with it the connection.
    if (size > MAX_RESPONSE_BYTES)
      throw new OutboundRequestError('RESPONSE_TOO_LARGE');
    chunks.push(chunk as Buffer);
  }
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
