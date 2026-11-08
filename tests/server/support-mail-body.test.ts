import { describe, expect, it } from 'vitest';

import {
  plainMail,
  replyMail,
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
