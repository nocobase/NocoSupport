import { describe, expect, it } from 'vitest';

import {
  splitMessage,
  wechatText,
} from '../../server/providers/support-wechat/content.js';
import {
  decrypt,
  encrypt,
  newEncodingAesKey,
  signature,
  signatureMatches,
  xmlField,
} from '../../server/providers/support-wechat/crypto.js';

describe('the callback encryption', () => {
  const key = newEncodingAesKey();

  it('makes a key WeCom takes', () => {
    expect(key).toHaveLength(43);
    expect(Buffer.from(`${key}=`, 'base64')).toHaveLength(32);
  });

  it('reads what was encrypted for this enterprise, of any length', () => {
    for (const message of ['<xml/>', '好'.repeat(100), 'x'.repeat(4096)])
      expect(decrypt(key, encrypt(key, message, 'corp'), 'corp')).toBe(message);
  });

  it('refuses another enterprise’s, another key’s, and what has been changed', () => {
    const encrypted = encrypt(key, 'hello', 'corp');
    expect(() => decrypt(key, encrypted, 'other')).toThrow();
    expect(() => decrypt(newEncodingAesKey(), encrypted, 'corp')).toThrow();
    expect(() => decrypt(key, 'not-base64-of-blocks', 'corp')).toThrow();
  });

  it('signs the sorted values with SHA-1, as WeCom’s documentation works it', () => {
    expect(signature('b', 'a', 'd', 'c')).toBe(signature('c', 'd', 'a', 'b'));
    expect(signature('token', '1', '2', 'enc')).toMatch(/^[0-9a-f]{40}$/);
    expect(signatureMatches('abc', 'abc')).toBe(true);
    expect(signatureMatches('abc', 'abd')).toBe(false);
    expect(signatureMatches('abc', undefined)).toBe(false);
  });

  it('reads a field of the flat XML, with or without CDATA', () => {
    const xml =
      '<xml><Encrypt><![CDATA[a+b/c=]]></Encrypt><CreateTime>123</CreateTime></xml>';
    expect(xmlField(xml, 'Encrypt')).toBe('a+b/c=');
    expect(xmlField(xml, 'CreateTime')).toBe('123');
    expect(xmlField(xml, 'Token')).toBeNull();
  });
});

describe('replies', () => {
  it('drops Markdown marks and keeps links readable', () => {
    expect(
      wechatText('# Title\n**bold** `code` [the guide](https://e.test)'),
    ).toBe('Title\nbold code the guide (https://e.test)');
  });

  it('leaves what fits alone', () => {
    expect(splitMessage('short')).toEqual(['short']);
  });

  it('counts bytes, cuts at a line or space, and never through a character', () => {
    expect(splitMessage('aaaa\nbbbb', 6)).toEqual(['aaaa', 'bbbb']);
    expect(splitMessage('aaaa bbbb', 6)).toEqual(['aaaa', 'bbbb']);
    const chinese = splitMessage('好'.repeat(5), 6);
    expect(chinese).toEqual(['好好', '好好', '好']);
    for (const piece of splitMessage('好 '.repeat(2000)))
      expect(Buffer.byteLength(piece)).toBeLessThanOrEqual(2048);
  });
});
