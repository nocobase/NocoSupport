import { describe, expect, it } from 'vitest';
import {
  detectMailServer,
  type MailDns,
} from '../../server/providers/support-mail/detect.js';

/** DNS answers by name; anything else fails as an unknown name would. */
function fakeDns(
  mx: Record<string, string[]> = {},
  srv: Record<string, { name: string; port: number }[]> = {},
): MailDns & { asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    resolveMx: async (domain) => {
      asked.push(`mx:${domain}`);
      const hosts = mx[domain];
      if (!hosts)
        throw Object.assign(new Error('ENOTFOUND'), { code: 'ENOTFOUND' });
      return hosts.map((exchange, priority) => ({ exchange, priority }));
    },
    resolveSrv: async (name) => {
      asked.push(`srv:${name}`);
      const records = srv[name];
      if (!records)
        throw Object.assign(new Error('ENOTFOUND'), { code: 'ENOTFOUND' });
      return records.map((r) => ({ ...r, priority: 0, weight: 0 }));
    },
  };
}

describe('finding the mail servers of an address', () => {
  it('knows a consumer domain without asking DNS', async () => {
    const dns = fakeDns();
    const found = await detectMailServer('someone@gmail.com', dns);
    expect(found).toMatchObject({
      kind: 'server',
      server: { imapHost: 'imap.gmail.com', smtpHost: 'smtp.gmail.com' },
    });
    expect(dns.asked).toEqual([]);
  });

  it('follows a business domain to where its MX records point, case and trailing dot aside', async () => {
    const found = await detectMailServer(
      'acme.test',
      fakeDns({
        'acme.test': ['ASPMX.L.GOOGLE.COM.', 'alt1.aspmx.l.google.com'],
      }),
    );
    expect(found).toMatchObject({
      kind: 'server',
      server: { imapHost: 'imap.gmail.com' },
    });
  });

  it('sends a Microsoft 365 domain to OAuth rather than a password', async () => {
    expect(
      await detectMailServer(
        'contoso.test',
        fakeDns({
          'contoso.test': ['contoso-test.mail.protection.outlook.com'],
        }),
      ),
    ).toMatchObject({ kind: 'oauth', type: 'microsoft' });
    // Personal Microsoft mail is named as such.
    expect(
      await detectMailServer('someone@hotmail.com', fakeDns()),
    ).toMatchObject({ kind: 'oauth', type: 'microsoft', name: 'Outlook.com' });
  });

  it('does not take a lookalike host for a known service', async () => {
    const found = await detectMailServer(
      'evil.test',
      fakeDns({ 'evil.test': ['mx.notgoogle.com'] }),
    );
    expect(found).toEqual({ kind: 'unknown' });
  });

  it('reads SRV records a self-hosted server publishes, telling TLS from STARTTLS', async () => {
    const found = await detectMailServer(
      'self.test',
      fakeDns(
        { 'self.test': ['mx.self.test'] },
        {
          '_imaps._tcp.self.test': [{ name: 'imap.self.test.', port: 993 }],
          '_submission._tcp.self.test': [{ name: 'smtp.self.test', port: 587 }],
        },
      ),
    );
    expect(found).toEqual({
      kind: 'server',
      name: 'self.test',
      server: {
        imapHost: 'imap.self.test',
        imapPort: 993,
        imapSecure: true,
        smtpHost: 'smtp.self.test',
        smtpPort: 587,
        smtpSecure: false,
        sentCopyMode: 'client',
      },
    });
  });

  it('ignores a record that says the service is not offered, and admits it knows nothing', async () => {
    const found = await detectMailServer(
      'none.test',
      fakeDns(
        {},
        {
          '_imaps._tcp.none.test': [{ name: '.', port: 0 }],
          '_submissions._tcp.none.test': [
            { name: 'smtp.none.test', port: 465 },
          ],
        },
      ),
    );
    expect(found).toEqual({ kind: 'unknown' });
    expect(await detectMailServer('not a domain', fakeDns())).toEqual({
      kind: 'unknown',
    });
  });
});

describe('services that share a parent domain or depend on a region', () => {
  it('tells Tencent Exmail from personal QQ Mail by the MX host', async () => {
    expect(
      await detectMailServer(
        'corp.test',
        fakeDns({ 'corp.test': ['mxbiz1.qq.com', 'mxbiz2.qq.com'] }),
      ),
    ).toMatchObject({
      name: 'Tencent Exmail',
      server: { imapHost: 'imap.exmail.qq.com' },
    });
    expect(
      await detectMailServer(
        'odd.test',
        fakeDns({ 'odd.test': ['mx3.qq.com'] }),
      ),
    ).toEqual({ kind: 'unknown' });
  });

  it('sends a Zoho organization to the servers of its data centre', async () => {
    expect(
      await detectMailServer('eu.test', fakeDns({ 'eu.test': ['mx.zoho.eu'] })),
    ).toMatchObject({
      name: 'Zoho Mail',
      server: { imapHost: 'imappro.zoho.eu', smtpHost: 'smtppro.zoho.eu' },
    });
  });

  it('upgrades iCloud submission with STARTTLS on 587', async () => {
    expect(await detectMailServer('a@icloud.com', fakeDns())).toMatchObject({
      server: {
        smtpHost: 'smtp.mail.me.com',
        smtpPort: 587,
        smtpSecure: false,
      },
    });
  });
});
