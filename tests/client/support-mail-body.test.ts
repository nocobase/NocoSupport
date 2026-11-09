import { describe, expect, it } from 'vitest';

import {
  mailText as pageText,
  mailTitle as pageTitle,
} from '../../client/pages/support/mail/body.js';
import {
  mailText as ticketText,
  mailTitle as ticketTitle,
} from '../../server/providers/support-mail/contracts.js';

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

describe('mail title', () => {
  const subjects = [
    ['Re: [#1] Reports stuck', 'Reports stuck'],
    ['RE: Fwd: re: Reports stuck', 'Reports stuck'],
    ['回复：转发: [#12] 报工卡住', '报工卡住'],
    ['AW: WG: Bericht', 'Bericht'],
    ['Reports [#1] and Re: notes', 'Reports [#1] and Re: notes'],
    ['Re: ', ''],
  ];

  it('drops reply and forward prefixes and the ticket number before the subject', () => {
    for (const [subject, title] of subjects)
      expect(ticketTitle(subject!)).toBe(title);
  });

  it('starts the claim form from the title the ticket would get', () => {
    for (const [subject] of subjects)
      expect(pageTitle(subject!)).toBe(ticketTitle(subject!));
  });
});
