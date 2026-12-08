import { Resolver } from 'node:dns/promises';

export interface DetectedEndpoints {
  readonly imapHost: string;
  readonly imapPort: number;
  readonly imapSecure: boolean;
  readonly smtpHost: string;
  readonly smtpPort: number;
  readonly smtpSecure: boolean;
  readonly sentCopyMode: 'server' | 'client';
}

/** What a mailbox's address says about where it lives. */
export type MailDetection =
  | {
      readonly kind: 'server';
      readonly name: string;
      readonly server: DetectedEndpoints;
    }
  // Only OAuth reaches it: Microsoft turned password sign-in off for IMAP and SMTP.
  | {
      readonly kind: 'oauth';
      readonly name: string;
      readonly type: 'microsoft';
    }
  | { readonly kind: 'unknown' };

export interface MailDns {
  resolveMx(domain: string): Promise<{ exchange: string; priority: number }[]>;
  resolveSrv(
    name: string,
  ): Promise<{ name: string; port: number; priority: number }[]>;
}

interface Service {
  readonly name: string;
  /** Consumer domains the service owns outright. */
  readonly domains?: readonly string[];
  /**
   * The MX hosts a business domain hosted there points to: a string matches that host or any below it; a pattern is
   * for a provider that shares its parent domain with another service.
   */
  readonly mx?: readonly (string | RegExp)[];
  readonly server?: DetectedEndpoints;
  /** For a provider whose servers depend on which MX host answered, such as a regional data centre. */
  readonly serverFor?: (mxHost: string) => DetectedEndpoints | undefined;
  readonly oauth?: 'microsoft';
}

const tls = (
  imapHost: string,
  smtpHost: string,
  sentCopyMode: 'server' | 'client',
  smtp: { port: number; secure: boolean } = { port: 465, secure: true },
): DetectedEndpoints => ({
  imapHost,
  imapPort: 993,
  imapSecure: true,
  smtpHost,
  smtpPort: smtp.port,
  smtpSecure: smtp.secure,
  sentCopyMode,
});

// Each entry follows the provider's own help pages. Services that keep what is sent over SMTP in their Sent folder say
// `server`; for the rest Mail saves the copy, since replies are matched through it. Checked against these pages on
// 2026-11-07. NetEase enterprise mail is left out: its servers differ by region and only third parties document its MX
// hosts.
// - Gmail: https://developers.google.com/workspace/gmail/imap/imap-smtp
// - Google Workspace MX: https://knowledge.workspace.google.com/admin/domains/set-up-mx-records-for-google-workspace
// - Microsoft basic authentication:
//   https://learn.microsoft.com/en-us/exchange/clients-and-mobile-in-exchange-online/deprecation-of-basic-authentication-exchange-online
// - Microsoft MX: https://learn.microsoft.com/en-us/microsoft-365/enterprise/external-domain-name-system-records
// - Yahoo: https://help.yahoo.com/kb/SLN4075.html
// - iCloud: https://support.apple.com/en-us/102525, https://support.apple.com/en-us/102374
// - Zoho: https://www.zoho.com/mail/help/imap-access.html, https://www.zoho.com/mail/help/zoho-smtp.html,
//   https://www.zoho.com/mail/help/adminconsole/configure-email-delivery.html
// - Fastmail: https://www.fastmail.help/hc/en-us/articles/1500000278342,
//   https://www.fastmail.help/hc/en-us/articles/1500000280261
// - QQ Mail: https://help.mail.qq.com/detail/0/1010
// - Tencent Exmail: https://open.work.weixin.qq.com/help2/pc/19886, https://open.work.weixin.qq.com/help2/pc/15333
// - NetEase: https://help.mail.163.com/faq.do?m=list&categoryID=90
// - Feishu: https://www.feishu.cn/hc/zh-CN/articles/902478147400
// - Lark: https://www.larksuite.com/hc/en-US/articles/378111206512
// - Alibaba: https://help.aliyun.com/zh/document_detail/36576.html
const ZOHO_MX =
  /(?:^|\.)(zoho\.(?:com|eu|in|com\.au|jp|com\.cn|sa)|zohocloud\.ca)$/;
const SERVICES: readonly Service[] = [
  {
    name: 'Gmail',
    domains: ['gmail.com', 'googlemail.com'],
    server: tls('imap.gmail.com', 'smtp.gmail.com', 'server'),
  },
  {
    name: 'Google Workspace',
    mx: ['google.com', 'googlemail.com'],
    server: tls('imap.gmail.com', 'smtp.gmail.com', 'server'),
  },
  // Microsoft's personal mail by its own name; a company's mail on Microsoft by its MX.
  {
    name: 'Outlook.com',
    domains: ['outlook.com', 'hotmail.com', 'live.com', 'msn.com'],
    oauth: 'microsoft',
  },
  {
    name: 'Microsoft 365',
    mx: ['mail.protection.outlook.com', 'mx.microsoft'],
    oauth: 'microsoft',
  },
  {
    name: 'Yahoo Mail',
    domains: ['yahoo.com', 'ymail.com'],
    server: tls('imap.mail.yahoo.com', 'smtp.mail.yahoo.com', 'client'),
  },
  {
    name: 'iCloud Mail',
    domains: ['icloud.com', 'me.com', 'mac.com'],
    mx: ['mail.icloud.com'],
    server: tls('imap.mail.me.com', 'smtp.mail.me.com', 'client', {
      port: 587,
      secure: false,
    }),
  },
  {
    name: 'Zoho Mail',
    domains: ['zoho.com', 'zohomail.com'],
    server: tls('imap.zoho.com', 'smtp.zoho.com', 'client'),
  },
  {
    // A business domain is on a paid organization plan, whose servers carry `pro` and the data centre's domain.
    name: 'Zoho Mail',
    mx: [ZOHO_MX],
    serverFor: (host) => {
      const centre = ZOHO_MX.exec(host)?.[1];
      return centre
        ? tls(`imappro.${centre}`, `smtppro.${centre}`, 'client')
        : undefined;
    },
  },
  {
    name: 'Fastmail',
    domains: ['fastmail.com', 'fastmail.fm'],
    mx: ['messagingengine.com'],
    server: tls('imap.fastmail.com', 'smtp.fastmail.com', 'client'),
  },
  {
    name: 'QQ Mail',
    domains: ['qq.com', 'foxmail.com', 'vip.qq.com'],
    server: tls('imap.qq.com', 'smtp.qq.com', 'client'),
  },
  {
    // Personal QQ Mail answers on mx1-3.qq.com; only the `mxbiz` hosts are Exmail.
    name: 'Tencent Exmail',
    mx: [/^mxbiz\d*\.qq\.com$/],
    server: tls('imap.exmail.qq.com', 'smtp.exmail.qq.com', 'client'),
  },
  ...(['163.com', '126.com', 'yeah.net'] as const).map((domain) => ({
    name: `NetEase ${domain}`,
    domains: [domain],
    server: tls(`imap.${domain}`, `smtp.${domain}`, 'client'),
  })),
  {
    name: 'Feishu Mail',
    mx: ['feishu.cn'],
    server: tls('imap.feishu.cn', 'smtp.feishu.cn', 'client'),
  },
  {
    name: 'Lark Mail',
    mx: ['larksuite.com'],
    server: tls('imap.larksuite.com', 'smtp.larksuite.com', 'client'),
  },
  {
    name: 'Alibaba Mail',
    mx: ['qiye.aliyun.com', 'mxhichina.com'],
    server: tls('imap.qiye.aliyun.com', 'smtp.qiye.aliyun.com', 'client'),
  },
];

const domainOf = (address: string) =>
  address
    .slice(address.lastIndexOf('@') + 1)
    .trim()
    .toLowerCase();

const matches = (host: string, rule: string | RegExp) =>
  typeof rule === 'string'
    ? host === rule || host.endsWith(`.${rule}`)
    : rule.test(host);

const found = (service: Service, mxHost = ''): MailDetection | undefined => {
  if (service.oauth)
    return { kind: 'oauth', name: service.name, type: service.oauth };
  const server = service.serverFor?.(mxHost) ?? service.server;
  return server ? { kind: 'server', name: service.name, server } : undefined;
};

/** A resolver that gives up quickly: the person is waiting on the form. */
export function systemDns(): MailDns {
  const resolver = new Resolver({ timeout: 3000, tries: 1 });
  return {
    resolveMx: (domain) => resolver.resolveMx(domain),
    resolveSrv: (name) => resolver.resolveSrv(name),
  };
}

/**
 * Finds the servers of the mailbox at `domain`: a consumer domain the table knows, then where its MX records point,
 * then the SRV records some self-hosted servers publish (RFC 6186, RFC 8314). Nothing leaves the application but
 * DNS queries.
 */
export async function detectMailServer(
  domainOrAddress: string,
  dns: MailDns,
): Promise<MailDetection> {
  const domain = domainOf(domainOrAddress).replace(/\.$/, '');
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return { kind: 'unknown' };
  const byDomain = SERVICES.find((s) => s.domains?.includes(domain));
  const known = byDomain && found(byDomain);
  if (known) return known;
  const mx = await dns.resolveMx(domain).catch(() => []);
  for (const record of [...mx].sort((a, b) => a.priority - b.priority)) {
    const host = record.exchange.toLowerCase().replace(/\.$/, '');
    const service = SERVICES.find((s) =>
      s.mx?.some((rule) => matches(host, rule)),
    );
    const result = service && found(service, host);
    if (result) return result;
  }
  return srv(domain, dns);
}

async function srv(domain: string, dns: MailDns): Promise<MailDetection> {
  const first = async (name: string) => {
    const records = await dns.resolveSrv(`${name}.${domain}`).catch(() => []);
    // A target of "." says the service is not offered here (RFC 2782).
    const usable = records
      .filter((r) => r.name && r.name !== '.' && r.port > 0)
      .sort((a, b) => a.priority - b.priority);
    return usable[0];
  };
  const [imaps, imap, submissions, submission] = await Promise.all([
    first('_imaps._tcp'),
    first('_imap._tcp'),
    first('_submissions._tcp'),
    first('_submission._tcp'),
  ]);
  const incoming = imaps ?? imap;
  const outgoing = submissions ?? submission;
  if (!incoming || !outgoing) return { kind: 'unknown' };
  return {
    kind: 'server',
    name: domain,
    server: {
      imapHost: incoming.name.toLowerCase().replace(/\.$/, ''),
      imapPort: incoming.port,
      // _imaps and _submissions are TLS from the start; the others upgrade with STARTTLS.
      imapSecure: Boolean(imaps),
      smtpHost: outgoing.name.toLowerCase().replace(/\.$/, ''),
      smtpPort: outgoing.port,
      smtpSecure: Boolean(submissions),
      sentCopyMode: 'client',
    },
  };
}
