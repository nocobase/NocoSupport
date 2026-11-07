import type { MailServerInput } from './types.js';

type Endpoints = Omit<MailServerInput, 'name'>;

const tls = (
  imapHost: string,
  smtpHost: string,
  sentCopyMode: MailServerInput['sentCopyMode'],
): Endpoints => ({
  imapHost,
  imapPort: 993,
  imapSecure: true,
  smtpHost,
  smtpPort: 465,
  smtpSecure: true,
  sentCopyMode,
});

// Common services, to fill the form with. Outlook and Microsoft 365 are left out: they no longer accept a
// password over IMAP and SMTP, only OAuth. Gmail keeps its own sent copies; the others may not, so they save one.
export const MAIL_SERVER_PRESETS = [
  { id: 'gmail', ...tls('imap.gmail.com', 'smtp.gmail.com', 'server') },
  { id: 'qq', ...tls('imap.qq.com', 'smtp.qq.com', 'client') },
  { id: 'netease163', ...tls('imap.163.com', 'smtp.163.com', 'client') },
  { id: 'feishu', ...tls('imap.feishu.cn', 'smtp.feishu.cn', 'client') },
  {
    id: 'exmail',
    ...tls('imap.exmail.qq.com', 'smtp.exmail.qq.com', 'client'),
  },
] as const;
