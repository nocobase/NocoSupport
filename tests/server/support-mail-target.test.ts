import { describe, expect, it } from 'vitest';
import {
  MAIL_TARGET_BLOCKED,
  resolveMailHost,
} from '../../server/providers/support-mail/target.js';

describe('mail server addresses', () => {
  it.each([
    'localhost',
    'mail.LOCALHOST.',
    '127.0.0.1',
    '127.1',
    '2130706433',
    '0x7f000001',
    '0.0.0.0',
    '::',
    '::1',
    '::ffff:7f00:1',
    '::127.0.0.1',
    'fe80::1',
    '169.254.169.254',
    '::ffff:169.254.169.254',
    '100.100.100.200',
    '168.63.129.16',
    'fd00:0ec2:0:0:0:0:0:0254',
    '64:ff9b::7f00:1',
  ])('never allows %s, even for private relays', async (host) => {
    await expect(resolveMailHost(host, true)).rejects.toMatchObject({
      code: MAIL_TARGET_BLOCKED,
    });
  });

  it.each([
    '10.0.0.1',
    '172.31.255.254',
    '192.168.0.1',
    '::ffff:192.168.0.1',
    'fc00::1',
    'fd12::1',
  ])('requires an operator opt-in for %s', async (host) => {
    await expect(resolveMailHost(host, false)).rejects.toMatchObject({
      code: MAIL_TARGET_BLOCKED,
    });
    await expect(resolveMailHost(host, true)).resolves.toBe(host);
  });

  it.each(['93.184.216.34', '2606:4700:4700::1111'])(
    'allows public %s',
    async (host) => {
      await expect(resolveMailHost(host, false)).resolves.toBe(host);
    },
  );
});
