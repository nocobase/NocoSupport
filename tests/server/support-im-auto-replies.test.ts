import { describe, expect, it } from 'vitest';

import {
  completeImReplies,
  shippedImReply,
} from '../../server/support/im-auto-replies.js';

describe('a channel’s automatic replies', () => {
  it('keeps the texts a team changed when what it kept also holds texts no longer sent', () => {
    const texts = completeImReplies(
      JSON.stringify({
        ack: { 'zh-CN': '收到：#{{number}}' },
        // Kept before these were dropped: passed over, and nothing else with them.
        finished: { 'zh-CN': '已结束' },
        resolvePrompt: { 'zh-CN': '解决了吗' },
      }),
    );
    expect(texts.ack['zh-CN']).toBe('收到：#{{number}}');
    expect(texts.ack['en-US']).toBe(shippedImReply('ack', 'en-US'));
    expect(Object.keys(texts)).toEqual(['ack', 'unbound', 'filesNotSent']);
  });
});
