/**
 * A rule on a support mailbox's list of ignored senders: a whole address, or `@domain` for every address at exactly
 * that domain. The same as the server's `IGNORED_SENDER` (`server/providers/support-mail/contracts.ts`).
 */
const IGNORED_SENDER = /^[^\s@]*@[^\s@]+\.[^\s@]+$/;

/** The list as typed, one rule a line: what it keeps, lower case and once each, and the lines that are no rule. */
export function parseIgnoredSenders(text: string): {
  rules: string[];
  invalid: string[];
} {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim().toLowerCase())
    .filter(Boolean);
  return {
    rules: [...new Set(lines.filter((line) => IGNORED_SENDER.test(line)))],
    invalid: lines.filter((line) => !IGNORED_SENDER.test(line)),
  };
}

/**
 * Domains anyone can have an address at: ignoring one would ignore customers too, so ignoring a mail does not offer
 * its domain. The list on a mailbox's settings still takes one written there on purpose.
 */
const PUBLIC_MAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'yahoo.com',
  'icloud.com',
  'me.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'gmx.com',
  'qq.com',
  'foxmail.com',
  '163.com',
  '126.com',
  'yeah.net',
  'sina.com',
  'sohu.com',
  'aliyun.com',
]);

/** What ignoring a mail can add for its sender: its address, and its domain unless anyone has an address there. */
export function senderRules(
  sender: string | undefined,
): { address: string; domain: string | null } | null {
  const address = (sender ?? '').trim().toLowerCase();
  const at = address.lastIndexOf('@');
  if (at < 1 || !IGNORED_SENDER.test(address)) return null;
  const domain = address.slice(at + 1);
  return {
    address,
    domain: PUBLIC_MAIL_DOMAINS.has(domain) ? null : `@${domain}`,
  };
}
