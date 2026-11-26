import { describe, expect, it } from 'vitest';

import { excerptOf } from '../../server/routes/support/help-center.js';

describe('a help center search result’s excerpt', () => {
  it('reads as plain text, without Markdown marks or addresses', () => {
    expect(
      excerptOf(
        'com/zh-CN/guides/upgrade/) 升级前先 **备份**，见 [文档](https://docs.example.com/a)。\n\n## 步骤\n- 运行 `docker load`',
        '备份',
      ),
    ).toBe('升级前先 备份，见 文档。 步骤 运行 docker load');
  });

  it('is cut around the first searched word, marked where it was cut', () => {
    const text = `${'甲'.repeat(200)}备份${'乙'.repeat(200)}`;
    const excerpt = excerptOf(text, '备份');
    expect(excerpt.startsWith('…')).toBe(true);
    expect(excerpt.endsWith('…')).toBe(true);
    expect(excerpt).toContain('备份');
    expect(excerpt.length).toBeLessThanOrEqual(142);
  });

  it('starts at the beginning when the word is near it, or not found', () => {
    const text = `备份${'乙'.repeat(300)}`;
    expect(excerptOf(text, '备份').startsWith('备份')).toBe(true);
    expect(excerptOf(text, '没有').startsWith('备份')).toBe(true);
  });
});
