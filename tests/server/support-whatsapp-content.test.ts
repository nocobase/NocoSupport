import { describe, expect, it } from 'vitest';

import { samePhone } from '../../server/providers/support-whatsapp/content.js';

// What a WhatsApp number means to support; the Cloud API's own reading is tested in `@nocobase/app-plugin-whatsapp`.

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
