import { expect, test } from 'vitest';

import { withHelpLinks } from '../../server/providers/support-agents/draft.js';
import { parseGapAdvice } from '../../server/providers/support-agents/gap-advice.js';

const help = 'https://support.example.com/main/help/';

test("an automatic reply ends with the help center articles it cites, after a label in the customer's language", () => {
  const help1 = {
    docId: 'a 1',
    title: 'Sign-in [spins]',
    version: 1,
    scope: 'help',
  };
  const help2 = { docId: 'b', title: '重置密码', version: 1, scope: 'help' };
  const others = [
    { docId: 'i', title: 'Runbook', version: 1, scope: 'internal' },
    {
      docId: 'c',
      title: 'Vendor page',
      version: 1,
      scope: 'external',
      url: 'https://vendor.example.com/x',
    },
  ];
  // One follows the label on its line; an internal article or an external page is never linked.
  expect(
    withHelpLinks('Clear the cache.', [help1, ...others], help, 'en-US'),
  ).toBe(
    'Clear the cache.\n\nReference: [Sign-in spins](https://support.example.com/main/help/a%201)',
  );
  // Several are a list under it.
  expect(withHelpLinks('请清除缓存。', [help1, help2], help, 'zh-CN')).toBe(
    '请清除缓存。\n\n参考：\n- [Sign-in spins](https://support.example.com/main/help/a%201)\n- [重置密码](https://support.example.com/main/help/b)',
  );
  // With no customer language known, the reply's own language says which label.
  expect(withHelpLinks('请清除浏览器缓存后重新登录。', [help2], help)).toBe(
    '请清除浏览器缓存后重新登录。\n\n参考：[重置密码](https://support.example.com/main/help/b)',
  );
  // Without the application's address, or with nothing of the help center cited, it stays as written.
  expect(withHelpLinks('Clear the cache.', [help1], null)).toBe(
    'Clear the cache.',
  );
  expect(withHelpLinks('Hi.', others, help)).toBe('Hi.');
  expect(withHelpLinks('', [help1], help)).toBe('');
});

test('gap advice writes a public article from an internal one only when an internal one answers it', () => {
  const sources = [
    {
      docId: 'i',
      title: 'Runbook',
      version: 1,
      scope: 'internal',
      excerpt: '',
    },
    { docId: 'h', title: 'Import', version: 1, scope: 'help', excerpt: '' },
  ];
  const answer = (source: number) =>
    JSON.stringify({
      placement: 'publish',
      source,
      section: 'Steps',
      title: 'When an import stops',
      visibility: 'internal',
      reason: 'The runbook has it.',
      outline: ['What to check'],
      content: null,
      unknowns: [],
    });
  expect(parseGapAdvice(answer(1), sources)).toMatchObject({
    placement: 'publish',
    target: { docId: 'i', scope: 'internal' },
    section: null,
    title: 'When an import stops',
    visibility: 'public',
  });
  // A public article is added to as it is.
  expect(parseGapAdvice(answer(2), sources)).toMatchObject({
    placement: 'existing',
    target: { docId: 'h' },
    section: 'Steps',
    title: null,
    visibility: null,
  });
});
