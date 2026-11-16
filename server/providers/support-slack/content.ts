// Turns Slack's `mrkdwn` text into the words a timeline keeps. Files that could not be kept on the ticket are said to
// exist rather than dropped.

import { imCopy } from '../../support/im-outbox.js';

const USER = /<@([A-Z0-9]+)(?:\|([^>]*))?>/g;

/** The people a text mentions, for looking up their names. */
export function mentionedUsers(text: string): string[] {
  return [...new Set([...text.matchAll(USER)].map((match) => match[1]))];
}

export function slackWords(input: {
  readonly text: string;
  /** How many of the message's files could not be kept on the ticket, and stay in the channel. */
  readonly fileCount: number;
  readonly botUserId: string | null;
  readonly names: ReadonlyMap<string, string>;
  readonly locale: unknown;
}): string {
  const words = input.text
    .replace(USER, (_match, id: string, label?: string) =>
      id === input.botUserId ? '' : `@${input.names.get(id) ?? label ?? id}`,
    )
    .replace(/<#[A-Z0-9]+(?:\|([^>]*))?>/g, (_match, name?: string) =>
      name ? `#${name}` : '',
    )
    .replace(
      /<!subteam\^[A-Z0-9]+(?:\|([^>]*))?>/g,
      (_match, name?: string) => name ?? '',
    )
    .replace(/<!(here|channel|everyone)(?:\|[^>]*)?>/g, '@$1')
    .replace(/<([^<>|]+)\|([^<>]*)>/g, (_match, url: string, label: string) =>
      label === url ? url : `${label} (${url})`,
    )
    .replace(/<([^<>]+)>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
  const note = input.fileCount ? imCopy(input.locale, 'channelAttachment') : '';
  return [words, note].filter(Boolean).join('\n');
}
