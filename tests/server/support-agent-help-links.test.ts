import { expect, test } from 'vitest';

import { withHelpLinks } from '../../server/providers/support-agents/draft.js';
import { parseGapAdvice } from '../../server/providers/support-agents/gap-advice.js';

const help = 'https://support.example.com/main/help/';

test('an automatic reply links the help center articles it cites, and nothing else', () => {
  const citations = [
    { docId: 'a 1', title: 'Sign-in [spins]', version: 1, scope: 'help' },
    { docId: 'b', title: 'Runbook', version: 1, scope: 'internal' },
    {
      docId: 'c',
      title: 'Vendor page',
      version: 1,
      scope: 'external',
      url: 'https://vendor.example.com/x',
    },
  ];
  expect(withHelpLinks('Clear the cache.', citations, help)).toBe(
    'Clear the cache.\n\n- [Sign-in spins](https://support.example.com/main/help/a%201)',
  );
  // Without the application's address, or with nothing of the help center cited, it stays as written.
  expect(withHelpLinks('Clear the cache.', citations, null)).toBe(
    'Clear the cache.',
  );
  expect(withHelpLinks('Hi.', citations.slice(1), help)).toBe('Hi.');
  expect(withHelpLinks('', citations, help)).toBe('');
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
