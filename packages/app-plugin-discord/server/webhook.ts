// A Discord channel webhook's address. Its path carries the webhook's token, so it is a secret: never logged, never
// put in an error.

/** The hosts Discord gives webhook addresses on: the web app's, its older domain's, and the test builds'. */
const WEBHOOK_HOSTS: readonly string[] = [
  'discord.com',
  'discordapp.com',
  'ptb.discord.com',
  'ptb.discordapp.com',
  'canary.discord.com',
  'canary.discordapp.com',
];
const WEBHOOK_PATH =
  /^(?:\/v\d+)?\/webhooks\/(\d{17,20})\/([\w-]{20,200})\/?$/u;

/** A webhook address that passed the check: the address to post to, and the webhook's id. */
export interface DiscordWebhookAddress {
  readonly url: string;
  readonly id: string;
}

/**
 * Checks a webhook address is Discord's, `https://discord.com/api/webhooks/{id}/{token}` (an API version after `/api`
 * and the other hosts Discord uses are accepted), or under `apiUrl` when one is configured for tests. Answers null for
 * anything else, a query or credentials included.
 */
export function parseWebhookUrl(
  value: unknown,
  apiUrl?: string,
): DiscordWebhookAddress | null {
  if (typeof value !== 'string' || !URL.canParse(value.trim())) return null;
  const url = new URL(value.trim());
  if (url.username || url.password || url.search || url.hash) return null;
  let rest: string | null = null;
  if (
    url.protocol === 'https:' &&
    !url.port &&
    WEBHOOK_HOSTS.includes(url.hostname) &&
    url.pathname.startsWith('/api/')
  )
    rest = url.pathname.slice('/api'.length);
  else if (apiUrl && URL.canParse(apiUrl)) {
    const api = new URL(apiUrl);
    const prefix = api.pathname.replace(/\/+$/u, '');
    if (url.origin === api.origin && url.pathname.startsWith(`${prefix}/`))
      rest = url.pathname.slice(prefix.length);
  }
  const match = rest === null ? null : WEBHOOK_PATH.exec(rest);
  if (!match) return null;
  return {
    url: `${url.origin}${url.pathname.replace(/\/$/u, '')}`,
    id: match[1],
  };
}
