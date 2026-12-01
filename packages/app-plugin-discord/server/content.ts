// Turns Discord's message text into the words a business keeps, and a reply into messages Discord will take. What a
// message cannot carry, files above all, is said to exist rather than dropped.

/** Discord takes this many characters in one message. */
export const MESSAGE_LIMIT = 2000;

const USER = /<@!?(\d+)>/g;

export function discordWords(input: {
  readonly text: string;
  readonly fileCount: number;
  readonly botUserId: string | null;
  /** Who was mentioned, as the message itself says. */
  readonly names: Readonly<Record<string, string>>;
  /** What is said in place of files the words cannot carry. */
  readonly attachmentNote: string;
}): string {
  const words = input.text
    .replace(USER, (_match, id: string) =>
      id === input.botUserId ? '' : `@${input.names[id] ?? id}`,
    )
    // A message says nothing about the names of the roles and channels it mentions.
    .replace(/<@&\d+>/g, '@role')
    .replace(/<#\d+>/g, '#channel')
    .replace(/<a?:(\w+):\d+>/g, ':$1:')
    .replace(/<t:(-?\d+)(?::[a-zA-Z])?>/g, (_match, seconds: string) =>
      new Date(Number(seconds) * 1000).toISOString(),
    )
    .trim();
  const note = input.fileCount ? input.attachmentNote : '';
  return [words, note].filter(Boolean).join('\n');
}

/** Cuts a reply into messages Discord will take, at a line or a word where there is one. */
export function splitMessage(
  text: string,
  limit: number = MESSAGE_LIMIT,
): string[] {
  const parts: string[] = [];
  let rest = text;
  while (rest.length > limit) {
    let cut = rest.lastIndexOf('\n', limit);
    if (cut <= 0) cut = rest.lastIndexOf(' ', limit);
    if (cut <= 0) {
      cut = limit;
      // Not through the middle of a character written as two code units.
      const code = rest.charCodeAt(cut - 1);
      if (code >= 0xd800 && code <= 0xdbff) cut -= 1;
    }
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^[\n ]/, '');
  }
  if (rest || !parts.length) parts.push(rest);
  return parts;
}
