import { expect, it } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import zhCN from '../../client/locales/zh-CN.js';
import { taskActivitySentence } from '../../client/pages/support/tasks/detail/timeline-data.js';
import type { TaskEntry } from '../../client/pages/support/tasks/types.js';

type Sentence = Parameters<typeof taskActivitySentence>;

// Says which copy a sentence used and with what, so the wording is checked by key.
const t = ((key: string, values?: Record<string, unknown>) =>
  `${key} ${JSON.stringify(values ?? {})}`) as unknown as Sentence[3];
const refs = { users: {}, tickets: {} } as unknown as Sentence[1];
const format = {} as Sentence[4];

function sentence(action: string, changes: unknown[]): string {
  const entry = { action, changes } as unknown as TaskEntry;
  return taskActivitySentence(entry, refs, 'Ann', t, format);
}

it('names a pull request as one, in GitHub’s spelling', () => {
  const url = 'https://github.com/NocoBase/NocoSupport/pull/2';
  expect(
    sentence('externalLinked', [
      { field: 'externalKey', from: null, to: 'NocoBase/NocoSupport#2' },
      { field: 'externalUrl', from: null, to: url },
    ]),
  ).toBe(
    `tasks.activity.externalLinkedPull {"actor":"Ann","key":"NocoBase/NocoSupport#2","platform":"navigation.github {}"}`,
  );
  expect(
    sentence('externalUnlinked', [
      { field: 'externalKey', from: 'NocoBase/NocoSupport#2', to: null },
      { field: 'externalUrl', from: url, to: null },
    ]),
  ).toBe(
    `tasks.activity.externalUnlinkedPull {"actor":"Ann","key":"NocoBase/NocoSupport#2","platform":"navigation.github {}"}`,
  );
});

it('names an issue, and an older entry without its address, as an issue', () => {
  expect(
    sentence('externalLinked', [
      { field: 'externalKey', from: null, to: 'noco/app#12' },
      {
        field: 'externalUrl',
        from: null,
        to: 'https://github.com/noco/app/issues/12',
      },
    ]),
  ).toBe(
    `tasks.activity.externalLinked {"actor":"Ann","key":"noco/app#12","platform":"navigation.github {}"}`,
  );
  expect(
    sentence('externalUnlinked', [
      { field: 'externalKey', from: 'noco/app#12', to: null },
    ]),
  ).toBe(
    `tasks.activity.externalUnlinked {"actor":"Ann","key":"noco/app#12","platform":"navigation.github {}"}`,
  );
});

it('names the platform the issue was on: as the entry says, or as an older entry’s address says', () => {
  expect(
    sentence('externalLinked', [
      { field: 'externalPlatform', from: null, to: 'jira' },
      { field: 'externalKey', from: null, to: 'DEMO-142' },
    ]),
  ).toBe(
    'tasks.activity.externalLinked {"actor":"Ann","key":"DEMO-142","platform":"tasks.platforms.jira.name {}"}',
  );
  expect(
    sentence('externalUnlinked', [
      { field: 'externalKey', from: 'PIP-12', to: null },
      {
        field: 'externalUrl',
        from: 'https://linear.app/pipeline/issue/PIP-12/fix',
        to: null,
      },
    ]),
  ).toBe(
    'tasks.activity.externalUnlinked {"actor":"Ann","key":"PIP-12","platform":"tasks.platforms.linear.name {}"}',
  );
  expect(
    sentence('externalLinked', [
      { field: 'externalKey', from: null, to: 'DEMO-7' },
      {
        field: 'externalUrl',
        from: null,
        to: 'https://acme.atlassian.net/browse/DEMO-7',
      },
    ]),
  ).toBe(
    'tasks.activity.externalLinked {"actor":"Ann","key":"DEMO-7","platform":"tasks.platforms.jira.name {}"}',
  );
});

it('has the pull request wording in both languages', () => {
  for (const copy of [enUS, zhCN]) {
    expect(copy.tasks.activity.externalLinkedPull).toContain('{{key}}');
    expect(copy.tasks.activity.externalUnlinkedPull).toContain('{{key}}');
    expect(copy.tasks.activity.externalLinked).toContain('{{platform}}');
    expect(copy.tasks.activity.externalUnlinked).toContain('{{platform}}');
  }
});
