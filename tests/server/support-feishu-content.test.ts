import { describe, expect, it } from 'vitest';

import { FeishuGateway } from '../../server/providers/support-feishu/gateway.js';
import { messageWords } from '../../server/providers/support-feishu/content.js';
import { titleOf } from '../../server/providers/support-im/title.js';

const BOT = 'ou_bot';

describe('what a Feishu message says', () => {
  it('drops the bot from a text and keeps other people by name', () => {
    expect(
      messageWords({
        messageType: 'text',
        content: JSON.stringify({ text: '@_user_1 请问 @_user_2 在吗' }),
        mentions: [
          { key: '@_user_1', openId: BOT, name: 'Bot' },
          { key: '@_user_2', openId: 'ou_a', name: '李四' },
        ],
        botOpenId: BOT,
        locale: 'zh-CN',
      }),
    ).toBe('请问 @李四 在吗');
  });

  it('reads rich text, plain or wrapped per language', () => {
    const post = {
      title: '题',
      content: [
        [
          { tag: 'text', text: '看 ' },
          { tag: 'a', text: '这里', href: 'https://example.test' },
        ],
        [{ tag: 'at', user_id: 'ou_a', user_name: '李四' }],
      ],
    };
    const expected = '题\n看 这里 (https://example.test)\n@李四';
    for (const content of [post, { zh_cn: post }])
      expect(
        messageWords({
          messageType: 'post',
          content: JSON.stringify(content),
          mentions: [],
          botOpenId: BOT,
          locale: 'zh-CN',
        }),
      ).toBe(expected);
  });

  it('says a file exists rather than dropping it, in the group’s language', () => {
    expect(
      messageWords({
        messageType: 'file',
        content: '{}',
        mentions: [],
        botOpenId: BOT,
        locale: 'en-US',
      }),
    ).toContain('file');
    expect(
      messageWords({
        messageType: 'text',
        content: 'not json',
        mentions: [],
        botOpenId: BOT,
        locale: 'zh-CN',
      }),
    ).toBe('');
  });

  it('titles a ticket from its first line, briefly', () => {
    expect(titleOf('\n第一行\n第二行', '兜底')).toBe('第一行');
    expect(titleOf('', '兜底')).toBe('兜底');
    expect(titleOf('字'.repeat(100), '兜底')).toHaveLength(81);
  });
});

describe('what the gateway says about a failure', () => {
  it('tells a server it cannot reach from one that refused', async () => {
    const gateway = new FeishuGateway(
      { appId: 'cli_x', appSecret: 'y', domain: 'feishu' },
      'http://127.0.0.1:1',
    );
    await expect(gateway.bot()).rejects.toMatchObject({ code: 'UNREACHABLE' });
  });
});
