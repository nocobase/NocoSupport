import { describe, expect, it } from 'vitest';

import {
  plainMail,
  quotingMail,
  replyMail,
  unquotedText,
} from '../../server/providers/support-mail/mail-body.js';

describe('a reply as mail', () => {
  it('shows what was formatted, and reads cleanly as text', () => {
    const mail = replyMail(
      'Hello **Li Lei**,\nthe fix is *live*.\n\n- step one\n- step two\n\nSee [the guide](https://example.test/guide).',
    );
    expect(mail.html).toContain('<strong>Li Lei</strong>');
    expect(mail.html).toContain('<em>live</em>');
    expect(mail.html).toContain('<br>');
    expect(mail.html).toContain('<li>step one</li>');
    expect(mail.html).toContain('<a href="https://example.test/guide">');
    // No Markdown marks left for a mail program that reads text alone.
    expect(mail.text).not.toMatch(/\*\*|\*live\*/u);
    expect(mail.text).toContain('Hello Li Lei,');
    expect(mail.text).toContain('https://example.test/guide');
  });

  it('never runs markup typed in, loads no picture from elsewhere, and keeps only mail addresses', () => {
    const mail = replyMail(
      [
        '<script>alert(1)</script>',
        'A picture: ![pixel](https://tracker.test/p.gif)',
        'A link: [x](javascript:alert(1)) and <b>bold</b>',
      ].join('\n\n'),
    );
    expect(mail.html).not.toContain('<script');
    expect(mail.html).toContain('&lt;script&gt;');
    expect(mail.html).not.toContain('<b>');
    expect(mail.html).not.toContain('<img');
    expect(mail.html).toContain(
      '<a href="https://tracker.test/p.gif">pixel</a>',
    );
    expect(mail.html).not.toMatch(/href="javascript:/u);
  });

  it('names a file written into the text, which goes as an attachment', () => {
    const mail = replyMail(
      'Here: ![screen.png](attachment://f-1) and [log.txt](attachment://f-2)',
    );
    expect(mail.html).not.toContain('attachment://');
    expect(mail.text).toContain('screen.png');
    expect(mail.text).toContain('log.txt');
  });
});

describe('plain text as mail', () => {
  it('keeps its lines and reads nothing as markup', () => {
    const mail = plainMail(
      '# Received\nTicket #12 is **open**.\n\nThanks <team>',
    );
    expect(mail.text).toBe(
      '# Received\nTicket #12 is **open**.\n\nThanks <team>',
    );
    expect(mail.html).toBe(
      '<p># Received<br>Ticket #12 is **open**.</p>\n<p>Thanks &lt;team&gt;</p>',
    );
  });
});

describe('an acknowledgement quoting the mail it answers', () => {
  it('quotes who wrote it, when, and its text, as text and as markup never run', () => {
    const mail = quotingMail('Received: ticket #7.', {
      from: { address: 'li@example.test', name: 'Li <Lei>' },
      at: new Date('2026-11-11T06:02:00Z'),
      text: 'Line one\r\n<b>two</b>\n\nThree',
    });
    expect(mail.text).toMatch(
      /^Received: ticket #7\.\n\nLi <Lei> <li@example\.test> · 2026-11-1\d \d\d:\d\d \(UTC[+-]\d\d:\d\d\)\n> Line one\n> <b>two<\/b>\n>\n> Three$/u,
    );
    expect(mail.html).toContain('<p>Received: ticket #7.</p>');
    expect(mail.html).toContain('<div class="gmail_quote">');
    expect(mail.html).toContain('Li &lt;Lei&gt; &lt;li@example.test&gt;');
    expect(mail.html).toContain('<p>Line one<br>&lt;b&gt;two&lt;/b&gt;</p>');
    expect(mail.html).not.toContain('<b>');
  });

  it('is the acknowledgement alone when there is nothing to quote', () => {
    expect(quotingMail('Received.', null)).toEqual(plainMail('Received.'));
    expect(
      quotingMail('Received.', { from: null, at: null, text: '  ' }),
    ).toEqual(plainMail('Received.'));
  });
});

describe('an acknowledgement without the mail it quoted', () => {
  it('keeps what was written above the quote, its signature included', () => {
    const ack = 'Hello,\n\nReceived: ticket #7.\n\nBest regards,\nSupport Team';
    const quoted = quotingMail(ack, {
      from: { address: 'jane@example.test', name: 'Jane' },
      at: new Date('2026-11-12T06:19:00Z'),
      text: 'Hi,\n\nThe export fails.',
    });
    expect(unquotedText(quoted.text)).toBe(ack);
    // Quoted without anyone to name.
    expect(
      unquotedText(
        quotingMail(ack, { from: null, at: null, text: 'The export fails.' })
          .text,
      ),
    ).toBe(ack);
    // Nothing quoted: as it is.
    expect(unquotedText(ack)).toBe(ack);
  });
});
