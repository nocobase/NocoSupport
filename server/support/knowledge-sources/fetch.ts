// Reading other websites for the knowledge base: public pages only, never this network's own addresses, and only what
// their robots.txt allows. An administrator names the address, so every hop of a redirect is checked as the first is.

import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import type { Readable } from 'node:stream';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';

import {
  guardedLookup,
  isBlockedAddress,
  isLocalhostName,
  TARGET_BLOCKED,
} from '../../providers/support-webhooks/target.js';

const TIMEOUT_MS = 20_000;
const MOST_BYTES = 3_000_000;
const MOST_REDIRECTS = 5;
const USER_AGENT = 'NocoSupportKnowledgeSync/1.0';

export type FetchRefusal =
  | 'URL_INVALID'
  | 'URL_PRIVATE'
  | 'ROBOTS_DISALLOWED'
  | 'FETCH_FAILED'
  | 'FETCH_STATUS'
  | 'FETCH_TOO_LARGE'
  | 'FETCH_NOT_TEXT';

export class FetchRefused extends Error {
  constructor(readonly code: FetchRefusal) {
    super(code);
  }
}

export interface Fetcher {
  /** The text at `url`, after its redirects, and the address it ended at. */
  text(url: string): Promise<{ readonly url: string; readonly body: string }>;
}

/** A web address an administrator may give: http or https, with no credentials in it. */
export function parsePublicUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new FetchRefused('URL_INVALID');
  }
  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.username ||
    url.password
  )
    throw new FetchRefused('URL_INVALID');
  url.hash = '';
  return url;
}

/** Refuses a host written as this network's own address or name; names are checked again as they are resolved. */
function checkLiteral(url: URL): void {
  const host = url.hostname.replace(/^\[|\]$/gu, '');
  if (isLocalhostName(host)) throw new FetchRefused('URL_PRIVATE');
  if (isIP(host) && isBlockedAddress(host))
    throw new FetchRefused('URL_PRIVATE');
}

interface Hop {
  readonly status: number;
  readonly location: string | null;
  readonly type: string;
  readonly body: string;
}

function decoded(response: IncomingMessage): Readable {
  const options = { maxOutputLength: MOST_BYTES + 1 };
  switch (response.headers['content-encoding']) {
    case 'gzip':
      return response.pipe(createGunzip(options));
    case 'deflate':
      return response.pipe(createInflate(options));
    case 'br':
      return response.pipe(createBrotliDecompress(options));
    default:
      return response;
  }
}

function hop(url: URL, allowPrivate: boolean): Promise<Hop> {
  const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const outgoing = request(
      url,
      {
        method: 'GET',
        headers: {
          'user-agent': USER_AGENT,
          accept:
            'text/html,application/xhtml+xml,application/xml,text/xml,text/plain;q=0.8',
          'accept-encoding': 'gzip, deflate, br',
        },
        // A fresh connection for every request: a pooled socket opened to an address checked earlier would skip the
        // lookup guard for this one.
        agent: false,
        ...(allowPrivate ? {} : { lookup: guardedLookup }),
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const location = response.headers.location ?? null;
        const type = response.headers['content-type'] ?? '';
        if (
          status < 200 ||
          status >= 300 ||
          (type && !/text|xml|html/iu.test(type))
        ) {
          clearTimeout(timer);
          response.destroy();
          resolve({ status, location, type, body: '' });
          return;
        }
        if (Number(response.headers['content-length'] ?? 0) > MOST_BYTES) {
          clearTimeout(timer);
          response.destroy();
          reject(new FetchRefused('FETCH_TOO_LARGE'));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        const stream = decoded(response);
        stopReading = () => {
          if (stream !== response) stream.destroy();
          response.destroy();
        };
        // maxOutputLength alone does not limit streaming zlib output.
        stream.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MOST_BYTES) {
            fail('FETCH_TOO_LARGE');
            return;
          }
          chunks.push(chunk);
        });
        stream.on('end', () => {
          clearTimeout(timer);
          resolve({
            status,
            location,
            type,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
        stream.on('error', () => fail('FETCH_FAILED'));
        if (stream !== response)
          response.on('error', () => fail('FETCH_FAILED'));
      },
    );
    let stopReading = () => {
      outgoing.destroy();
    };
    const timer = setTimeout(() => fail('FETCH_FAILED'), TIMEOUT_MS);
    function fail(code: FetchRefusal) {
      clearTimeout(timer);
      stopReading();
      reject(new FetchRefused(code));
    }
    outgoing.on('error', (error: NodeJS.ErrnoException) =>
      fail(error.code === TARGET_BLOCKED ? 'URL_PRIVATE' : 'FETCH_FAILED'),
    );
    outgoing.end();
  });
}

/**
 * Reads public pages over HTTP. Every address a name resolves to is checked as the connection is made, so a name
 * changed after a check cannot reach this network. `allowPrivate` is for tests, whose sites run on this machine; an
 * installation never sets it.
 */
export function createFetcher(
  options: { readonly allowPrivate?: boolean } = {},
): Fetcher {
  const allowPrivate = options.allowPrivate ?? false;
  return {
    async text(value) {
      let url = parsePublicUrl(value);
      for (let count = 0; count <= MOST_REDIRECTS; count += 1) {
        if (!allowPrivate) checkLiteral(url);
        const response = await hop(url, allowPrivate);
        if (response.status >= 300 && response.status < 400) {
          if (!response.location) throw new FetchRefused('FETCH_STATUS');
          url = parsePublicUrl(new URL(response.location, url).href);
          continue;
        }
        if (response.status < 200 || response.status >= 300)
          throw new FetchRefused('FETCH_STATUS');
        if (response.type && !/text|xml|html/iu.test(response.type))
          throw new FetchRefused('FETCH_NOT_TEXT');
        return { url: url.href, body: response.body };
      }
      throw new FetchRefused('FETCH_STATUS');
    },
  };
}

export interface Robots {
  /** Path prefixes kept from every agent (`*`) and from ours. */
  readonly disallowed: readonly string[];
  /** The sitemaps it names. */
  readonly sitemaps: readonly string[];
}

/**
 * What a site's robots.txt says: nothing when it has none or cannot be read. Only the groups for every agent (`*`)
 * and for ours are read, and `Allow` is not weighed against them: when in doubt, keep out.
 */
export async function readRobots(
  fetcher: Fetcher,
  origin: string,
): Promise<Robots> {
  let body: string;
  try {
    body = (await fetcher.text(`${origin}/robots.txt`)).body;
  } catch {
    return { disallowed: [], sitemaps: [] };
  }
  const disallowed: string[] = [];
  const sitemaps: string[] = [];
  let applies = false;
  let inAgents = false;
  for (const raw of body.split(/\r?\n/u)) {
    const line = raw.replace(/#.*$/u, '').trim();
    const [field = '', ...rest] = line.split(':');
    const value = rest.join(':').trim();
    const key = field.trim().toLowerCase();
    if (key === 'user-agent') {
      const ours =
        value === '*' ||
        (value !== '' &&
          USER_AGENT.toLowerCase().startsWith(value.toLowerCase()));
      applies = inAgents ? applies || ours : ours;
      inAgents = true;
    } else {
      inAgents = false;
      if (key === 'sitemap' && value) sitemaps.push(value);
      else if (key === 'disallow' && applies && value) disallowed.push(value);
    }
  }
  return { disallowed, sitemaps };
}

/** Whether robots.txt keeps `url` out. */
export function isDisallowed(
  url: string,
  disallowed: readonly string[],
): boolean {
  const { pathname } = new URL(url);
  return disallowed.some((path) => pathname.startsWith(path));
}
