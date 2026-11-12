import { describe, expect, it } from 'vitest';

import { FeishuGateway } from '../../server/providers/support-feishu/gateway.js';
import {
  messageFiles,
  messageWords,
} from '../../server/providers/support-feishu/content.js';
import { titleOf } from '../../server/providers/support-im/title.js';
import {
  fileMarker,
  placeFiles,
  withoutFileMarkers,
} from '../../server/providers/support-im/files.js';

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

  it('names the images and files a message holds, and says only of those not kept', () => {
    const post = JSON.stringify({
      zh_cn: {
        content: [
          [{ tag: 'text', text: '看图' }],
          [
            { tag: 'img', image_key: 'img_a' },
            { tag: 'media', file_key: 'file_v', image_key: 'img_cover' },
          ],
        ],
      },
    });
    expect(messageFiles('post', post)).toEqual([
      { key: 'img_a', type: 'image', name: null, kind: 'image' },
      { key: 'file_v', type: 'file', name: null, kind: 'video' },
    ]);
    expect(
      messageFiles(
        'file',
        JSON.stringify({ file_key: 'f', file_name: 'a.pdf' }),
      ),
    ).toEqual([{ key: 'f', type: 'file', name: 'a.pdf', kind: 'file' }]);
    expect(
      messageFiles('audio', JSON.stringify({ file_key: 'v', duration: 3000 })),
    ).toEqual([{ key: 'v', type: 'file', name: null, kind: 'audio' }]);
    // A sticker cannot be downloaded.
    expect(messageFiles('sticker', JSON.stringify({ file_key: 's' }))).toEqual(
      [],
    );

    const words = (
      messageType: string,
      content: string,
      missed: ReadonlySet<string>,
    ) =>
      messageWords({
        messageType,
        content,
        mentions: [],
        botOpenId: BOT,
        locale: 'zh-CN',
        missed,
      });
    // Downloaded, a file kept in rich text is marked where it stood, to become the file once stored; one not kept is
    // listed under the message with why, so the words say nothing of it. A message of a file alone has no words.
    expect(words('post', post, new Set())).toBe(
      `看图\n${fileMarker('img_a')}${fileMarker('file_v')}`,
    );
    expect(words('post', post, new Set(['file_v']))).toBe(
      `看图\n${fileMarker('img_a')}`,
    );
    const image = JSON.stringify({ image_key: 'img_a' });
    expect(words('image', image, new Set())).toBe('');
    expect(words('image', image, new Set(['img_a']))).toBe('');
    expect(
      words(
        'post',
        JSON.stringify({ content: [[{ tag: 'img', image_key: 'img_a' }]] }),
        new Set(['img_a']),
      ),
    ).toBe('');
    // Stored, each marked file stands where it was; one not kept leaves nothing behind.
    const shot = new File(['x'], 'shot.png', { type: 'image/png' });
    expect(
      placeFiles(
        `看图\n${fileMarker('img_a')}\n后面的话${fileMarker('gone')}`,
        [{ file: shot, id: 'f-1', mimeType: 'image/png' }],
        new Map([[shot, 'img_a']]),
      ),
    ).toBe('看图\n\n![shot.png](attachment://f-1)\n\n后面的话');
    // An image written within a line is a paragraph of its own, the words before and after it their own too.
    expect(
      placeFiles(
        `先说一句 ${fileMarker('img_a')} 再说一句`,
        [{ file: shot, id: 'f-1', mimeType: 'image/png' }],
        new Map([[shot, 'img_a']]),
      ),
    ).toBe('先说一句\n\n![shot.png](attachment://f-1)\n\n再说一句');
    expect(withoutFileMarkers(`看图${fileMarker('img_a')}`)).toBe('看图');
    // Read without downloading, the words still say where a file stood.
    expect(
      messageWords({
        messageType: 'post',
        content: post,
        mentions: [],
        botOpenId: BOT,
        locale: 'zh-CN',
      }),
    ).toMatch(/^看图\n\[附件未同步，请到群里查看\]/u);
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
