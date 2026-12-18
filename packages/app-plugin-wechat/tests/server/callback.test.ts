import { createCipheriv } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openCallback, verifyAddress } from '../../server/channel.js';
import {
  decrypt,
  encrypt,
  newEncodingAesKey,
  signature,
} from '../../server/crypto.js';

const secrets = {
  callbackToken: 'callback-token',
  encodingAesKey: newEncodingAesKey(),
  corpId: 'corp',
};
const now = 1_800_000_000;
const message = 'hello';
const encrypted = encrypt(secrets.encodingAesKey, message, secrets.corpId);

// Sign the supplied values so that a signature mismatch cannot mask a missing check.
function openBoth(
  overrides: Record<string, string | undefined> = {},
  ciphertext = encrypted,
) {
  const config = { ...secrets, ...overrides };
  const { timestamp, nonce } = {
    timestamp: String(now),
    nonce: '2',
    ...overrides,
  };
  const query = {
    timestamp,
    nonce,
    signature:
      'signature' in overrides
        ? overrides.signature
        : signature(
            config.callbackToken ?? '',
            timestamp ?? '',
            nonce ?? '',
            ciphertext,
          ),
  };
  return [
    openCallback(`<xml><Encrypt>${ciphertext}</Encrypt></xml>`, query, config),
    verifyAddress({ ...query, echostr: ciphertext }, config),
  ];
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now * 1000 + 999);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('WeCom events and address checks', () => {
  it('accepts the same valid delivery again within the window', () => {
    expect(openBoth()).toEqual([message, message]);
    expect(openBoth()).toEqual([message, message]);
  });

  it.each([-300, 0, 300])(
    'accepts a clock difference of %i seconds',
    (offset) => {
      expect(openBoth({ timestamp: String(now + offset) })).toEqual([
        message,
        message,
      ]);
    },
  );

  it.each([
    String(now - 301),
    String(now + 301),
    'invalid',
    '1.8e9',
    `${now}.0`,
    `+${now}`,
    ` ${now}`,
    `${now}ms`,
    String(now * 1000),
  ])('refuses timestamp %s even with a matching signature', (timestamp) => {
    expect(openBoth({ timestamp })).toEqual([null, null]);
  });

  it.each([
    'callbackToken',
    'encodingAesKey',
    'corpId',
    'signature',
    'timestamp',
    'nonce',
  ])('requires a nonblank %s', (field) => {
    for (const value of [undefined, '', ' \t']) {
      const payload =
        field === 'corpId'
          ? encrypt(secrets.encodingAesKey, message, value ?? '')
          : encrypted;
      expect(openBoth({ [field]: value }, payload)).toEqual([null, null]);
    }
  });
});

describe('WeCom padding', () => {
  // Encrypt raw bytes without the normal helper, which always pads correctly.
  function seal(plain: Buffer) {
    const key = Buffer.from(secrets.encodingAesKey, 'base64');
    const cipher = createCipheriv('aes-256-cbc', key, key.subarray(0, 16));
    cipher.setAutoPadding(false);
    return Buffer.concat([cipher.update(plain), cipher.final()]).toString(
      'base64',
    );
  }

  it.each([1, 32])('accepts %i padding bytes', (padding) => {
    const text = 'x'.repeat(64 - 20 - secrets.corpId.length - padding);
    const { encodingAesKey, corpId } = secrets;
    expect(
      decrypt(encodingAesKey, encrypt(encodingAesKey, text, corpId), corpId),
    ).toBe(text);
  });

  it.each([
    ['too little room for the header', Buffer.alloc(32, 13)],
    [
      'an incomplete WeCom block',
      Buffer.concat([
        Buffer.alloc(20),
        Buffer.from('corp'),
        Buffer.alloc(24, 24),
      ]),
    ],
    ['zero padding', Buffer.alloc(32)],
    ['oversized padding', Buffer.alloc(64, 33)],
    [
      'inconsistent padding',
      Buffer.concat([
        Buffer.alloc(20),
        Buffer.from('corp'),
        Buffer.from([7, 8, 8, 8, 8, 8, 8, 8]),
      ]),
    ],
  ] as const)('rejects %s', (_, plain) => {
    const ciphertext = seal(plain);
    expect(() =>
      decrypt(secrets.encodingAesKey, ciphertext, secrets.corpId),
    ).toThrow('Malformed padding.');
    expect(openBoth({}, ciphertext)).toEqual([null, null]);
  });
});
