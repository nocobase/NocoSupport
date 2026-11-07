import type { MailServerInput } from './types.js';

export type ServerEndpoints = Omit<MailServerInput, 'name'>;

export const BLANK_SERVER: ServerEndpoints = {
  imapHost: '',
  imapPort: 993,
  imapSecure: true,
  smtpHost: '',
  smtpPort: 465,
  smtpSecure: true,
  sentCopyMode: 'server',
};

/** What the server found for an email domain. */
export type MailDetection =
  | { kind: 'server'; name: string; server: ServerEndpoints }
  | { kind: 'oauth'; name: string; type: 'microsoft' }
  | { kind: 'unknown' };
