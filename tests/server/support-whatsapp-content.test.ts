import { describe, expect, it } from 'vitest';

import {
  verifySignature,
  webhookEvents,
} from '../../server/providers/support-whatsapp/channel.js';
import {
  samePhone,
  whatsappText,
} from '../../server/providers/support-whatsapp/content.js';

describe('a reply in WhatsApp’s markup', () => {
  it('turns Markdown into what WhatsApp shows', () => {
    expect(whatsappText('# 标题\n**粗** ~~删~~ [链接](https://a.test)')).toBe(
      '*标题*\n*粗* ~删~ 链接 (https://a.test)',
    );
  });

  it('stays within what WhatsApp takes', () => {
    expect(whatsappText('字'.repeat(5000))).toHaveLength(4096);
  });
});

describe('a contact’s phone and a WhatsApp number', () => {
  it('match with or without the country code, but not by chance', () => {
    expect(samePhone('13912345678', '8613912345678')).toBe(true);
    expect(samePhone('+8613912345678', '8613912345678')).toBe(true);
    expect(samePhone('+44 7911 123456', '447911123456')).toBe(true);
    expect(samePhone('13912345679', '8613912345678')).toBe(false);
    expect(samePhone('5678', '8613912345678')).toBe(false);
    expect(samePhone(null, '8613912345678')).toBe(false);
  });
});

describe('the Cloud API layer taken from NocoCRM', () => {
  it('checks the signature against the raw body', () => {
    const body = new TextEncoder().encode('{"a":1}');
    expect(verifySignature('secret', body, undefined)).toBe(false);
    expect(verifySignature('secret', body, 'sha256=00')).toBe(false);
    expect(verifySignature('', body, 'sha256=00')).toBe(false);
  });

  it('reads nothing from what is not WhatsApp’s', () => {
    expect(webhookEvents({ object: 'page', entry: [] }, 'now')).toEqual([]);
  });
});
