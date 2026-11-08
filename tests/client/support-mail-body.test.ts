import { describe, expect, it } from 'vitest';

import { mailText as pageText } from '../../client/pages/support/mail/body.js';
import { mailText as ticketText } from '../../server/providers/support-mail/contracts.js';

describe('mail text', () => {
  const mail =
    '\r\n\r\nHello,  \r\nline two\r\n\r\n\r\n\r\nNext paragraph\nlast line  \n\n';

  it('keeps each line, one blank line between paragraphs and none around', () => {
    expect(ticketText(mail)).toBe(
      'Hello,  \nline two\n\nNext paragraph  \nlast line',
    );
  });

  it('reads on the pending mail page as its ticket will', () => {
    expect(pageText(mail)).toBe(ticketText(mail));
  });
});
