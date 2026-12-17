// WeCom's callback encryption: a SHA-1 signature over the sorted values, and AES-256-CBC over 16 random bytes, the message's
// length, the message and the enterprise's ID.

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

const BLOCK = 32;

const keyOf = (encodingAesKey: string): Buffer => {
  const key = Buffer.from(`${encodingAesKey}=`, 'base64');
  if (key.length !== BLOCK) throw new Error('Not an EncodingAESKey.');
  return key;
};

export function newCallbackToken(): string {
  return randomBytes(16).toString('hex');
}

/** 43 characters that decode, with the padding WeCom adds, to a 32-byte key. */
export function newEncodingAesKey(): string {
  return randomBytes(BLOCK).toString('base64').slice(0, 43);
}

export function signature(
  token: string,
  timestamp: string,
  nonce: string,
  encrypted: string,
): string {
  return createHash('sha1')
    .update([token, timestamp, nonce, encrypted].sort().join(''))
    .digest('hex');
}

export function signatureMatches(
  expected: string,
  given: string | undefined,
): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(given ?? '');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The message inside, or throws when it is malformed or was encrypted for another enterprise. */
export function decrypt(
  encodingAesKey: string,
  encrypted: string,
  receiveId: string,
): string {
  const key = keyOf(encodingAesKey);
  const decipher = createDecipheriv('aes-256-cbc', key, key.subarray(0, 16));
  decipher.setAutoPadding(false);
  const plain = Buffer.concat([
    decipher.update(encrypted, 'base64'),
    decipher.final(),
  ]);
  const padding = plain[plain.length - 1];
  if (
    !padding ||
    padding > BLOCK ||
    plain.length % BLOCK !== 0 ||
    plain.length < 20 + padding ||
    !plain.subarray(-padding).every((byte) => byte === padding)
  )
    throw new Error('Malformed padding.');
  const body = plain.subarray(16, plain.length - padding);
  const length = body.readUInt32BE(0);
  if (4 + length > body.length) throw new Error('Malformed length.');
  if (body.subarray(4 + length).toString('utf8') !== receiveId)
    throw new Error('Meant for another enterprise.');
  return body.subarray(4, 4 + length).toString('utf8');
}

/** The other direction, which only something playing WeCom needs: the application never encrypts a reply. */
export function encrypt(
  encodingAesKey: string,
  message: string,
  receiveId: string,
): string {
  const key = keyOf(encodingAesKey);
  const text = Buffer.from(message, 'utf8');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(text.length);
  const body = Buffer.concat([
    randomBytes(16),
    length,
    text,
    Buffer.from(receiveId, 'utf8'),
  ]);
  const padding = BLOCK - (body.length % BLOCK);
  const cipher = createCipheriv('aes-256-cbc', key, key.subarray(0, 16));
  cipher.setAutoPadding(false);
  return Buffer.concat([
    cipher.update(Buffer.concat([body, Buffer.alloc(padding, padding)])),
    cipher.final(),
  ]).toString('base64');
}

/** One field of the flat XML WeCom sends, with or without CDATA. */
export function xmlField(xml: string, name: string): string | null {
  const match = new RegExp(
    `<${name}>(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([^<]*))</${name}>`,
  ).exec(xml);
  return match ? (match[1] ?? match[2] ?? '') : null;
}
