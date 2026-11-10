import { describe, expect, it } from 'vitest';

import {
  parseIgnoredSenders,
  senderRules,
} from '../../client/pages/support/mail/ignored-senders.js';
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

describe('ignored senders', () => {
  it('keeps addresses and domains as typed, lower case and once each, and names the rest', () => {
    expect(
      parseIgnoredSenders(
        ' Alerts@Vendor.test \n\n@News.test\nalerts@vendor.test\nnewsletter\n@nodot',
      ),
    ).toEqual({
      rules: ['alerts@vendor.test', '@news.test'],
      invalid: ['newsletter', '@nodot'],
    });
  });

  it("offers a sender's domain only where not anyone can have an address", () => {
    expect(senderRules('Deals@Promo.test')).toEqual({
      address: 'deals@promo.test',
      domain: '@promo.test',
    });
    expect(senderRules('someone@gmail.com')).toEqual({
      address: 'someone@gmail.com',
      domain: null,
    });
    expect(senderRules('')).toBeNull();
  });
});
