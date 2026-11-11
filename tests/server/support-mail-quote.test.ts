import { describe, expect, it } from 'vitest';

import { replyWithoutQuote } from '../../server/providers/support-mail/quote.js';

const text = (value: string) => replyWithoutQuote({ text: value });
const html = (value: string) => replyWithoutQuote({ html: value });

describe('what a reply newly says, without the mail it quotes', () => {
  it('cuts at the line QQ Mail and Foxmail open a quote with', () => {
    expect(
      text(
        [
          '希望尽快回复，很急',
          '------------------ Original ------------------',
          'From:  "Test Mailbox"<help@example.test>;',
          'Date:  Wed, Nov 11, 2026 03:19 PM',
          'Subject:  [#85] 测试新建工单',
          '',
          '我们已收到您的邮件，并为您创建了工单 #85。',
        ].join('\n'),
      ),
    ).toBe('希望尽快回复，很急');
  });

  it("reads QQ Mail's text part, which writes its spaces as entities", () => {
    expect(
      text(
        '&nbsp;\n&nbsp;希望尽快回复，很急\n\n\n------------------&nbsp;Original&nbsp;------------------\nFrom: &nbsp;"Support"<help@example.test>;\nDate: &nbsp;Wed, Nov 11, 2026 03:19 PM\n\n您好：',
      ),
    ).toBe('希望尽快回复，很急');
  });

  it("cuts at Gmail's and Apple Mail's attribution, in English or Chinese, even broken over two lines", () => {
    expect(
      text(
        'Thanks, that fixed it.\n\nOn Wed, 11 Nov 2026 at 15:19, Support <help@example.test> wrote:\n> Try again now.',
      ),
    ).toBe('Thanks, that fixed it.');
    expect(
      text(
        'Still broken.\n\nOn Wed, 11 Nov 2026 at 15:19, Support <help@example.test>\nwrote:\n> Try again now.',
      ),
    ).toBe('Still broken.');
    expect(
      text(
        '好的，谢谢\n\n在 2026-11-11 15:19:00，"Support" <help@example.test> 写道：\n> 请再试一次',
      ),
    ).toBe('好的，谢谢');
    expect(
      text(
        '收到\n\nSupport <help@example.test> 于2026年11月11日周三 15:19写道：\n> 请再试一次',
      ),
    ).toBe('收到');
  });

  it("cuts at Outlook's and NetEase's headers and rules", () => {
    expect(
      text(
        'See attached.\n\n________________________________\nFrom: Support <help@example.test>\nSent: Wednesday, November 11, 2026 3:19 PM\nTo: Ada\n\nTry again now.',
      ),
    ).toBe('See attached.');
    expect(
      text(
        '附件是日志\n\n发件人: Support <help@example.test>\n发送时间: 2026年11月11日 15:19\n收件人: Ada\n主题: [#85] 测试\n\n请再试一次',
      ),
    ).toBe('附件是日志');
    expect(
      text(
        '已处理\n---- 回复的原邮件 ----\n| 发件人 | Support <help@example.test> |\n请再试一次',
      ),
    ).toBe('已处理');
    expect(text('OK\n\n-----Original Message-----\nFrom: x')).toBe('OK');
    // Outlook for iOS signs above the quote: the signature goes with it.
    expect(
      text(
        '多谢\n\n获取 Outlook for iOS<https://aka.ms/o0ukef>\n________________________________\n发件人: Support <help@example.test>\n发送时间: Wednesday, November 11, 2026 3:19:44 PM\n\n您好',
      ),
    ).toBe('多谢');
  });

  it('cuts plain text quoting at its run of quoted lines to the end', () => {
    expect(text('Done.\n\n> Try again now.\n>\n> Support')).toBe('Done.');
    // A quoted line followed by more of their own words is not the end of what they wrote.
    expect(text('> Is it fixed?\nYes, fixed.')).toBeNull();
  });

  it("finds a quote by its markup when the mail has no text, as Outlook's and Gmail's HTML mark it", () => {
    expect(
      html(
        '<div dir="ltr">Thanks!<br>It works.</div><div class="gmail_quote"><div class="gmail_attr">On Wed, Support wrote:</div><blockquote>Try again.</blockquote></div>',
      ),
    ).toBe('Thanks!\nIt works.');
    expect(
      html(
        '<p>Here is the log.</p><div id="appendonsend"></div><hr><div id="divRplyFwdMsg"><b>From:</b> Support</div><div>Try again.</div>',
      ),
    ).toBe('Here is the log.');
  });

  it('keeps the whole mail when nothing marks a quote, or nothing is left above one', () => {
    expect(text('Hello,\nmy printer is broken.')).toBeNull();
    expect(
      text(
        '------------------ Original ------------------\nFrom: x\nreply inside',
      ),
    ).toBeNull();
    // A sender line in what they wrote, with no date after it, is not a header.
    expect(text('From: our accounting team\nThey need an invoice.')).toBeNull();
  });
});
