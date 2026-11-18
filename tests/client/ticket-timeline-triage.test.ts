import { describe, expect, it } from 'vitest';

import zhCN from '../../client/locales/zh-CN.js';
import {
  type Triage,
  triageSentence,
  withTriages,
} from '../../client/pages/support/tickets/detail/agent-triage-data.js';
import { fieldChangeParts } from '../../client/pages/support/tickets/detail/field-change.js';
import { ordered } from '../../client/pages/support/tickets/detail/timeline-data.js';
import type {
  Entry,
  EntryRefs,
} from '../../client/pages/support/tickets/types.js';

/** The application's own Chinese copy, looked up and filled in as i18next does. */
const t = (key: string, options: Record<string, unknown> = {}): string => {
  const value = key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === 'object'
          ? (node as Record<string, unknown>)[part]
          : undefined,
      zhCN,
    );
  if (typeof value !== 'string') throw new Error(`No copy for ${key}`);
  return value.replace(/\{\{(\w+)\}\}/gu, (_, name: string) =>
    String(options[name]),
  );
};

const entry = (id: string, at: string, fields: Partial<Entry> = {}): Entry =>
  ({ id, at, type: 'activity', action: 'created', ...fields }) as Entry;

const triage = (at: string, fields: Partial<Triage> = {}): Triage => ({
  runId: `run-${at}`,
  at,
  priority: 'low',
  reason: '一般咨询，可以等。',
  suggestions: [],
  ...fields,
});

describe('the ticket timeline', () => {
  it('puts what the customer wrote before what was done about it at the same moment', () => {
    const at = '2026-11-08T13:15:09.820Z';
    const created = entry('0001', at);
    const message = entry('0002', at, { type: 'customerMessage' });
    const assigned = entry('0003', at, { action: 'assigned' });
    expect(ordered([assigned, created, message]).map((e) => e.id)).toEqual([
      '0002',
      '0001',
      '0003',
    ]);
    // A moment earlier still comes first, whoever wrote it.
    const earlier = entry('0009', '2026-11-08T13:15:09.819Z');
    expect(ordered([message, earlier])[0]?.id).toBe('0009');
  });

  it('places each triage after the entries of its moment, and leaves one before the loaded page for that page', () => {
    const entries = [
      entry('a', '2026-11-08T10:00:00.000Z', { type: 'customerMessage' }),
      entry('b', '2026-11-08T10:00:00.000Z'),
      entry('c', '2026-11-08T11:00:00.000Z', { type: 'reply' }),
    ];
    const first = triage('2026-11-08T10:00:00.000Z');
    const second = triage('2026-11-08T12:00:00.000Z');
    const items = withTriages(entries, [first, second]);
    expect(items).toEqual([entries[0], entries[1], first, entries[2], second]);

    const older = triage('2026-11-08T09:00:00.000Z');
    expect(
      withTriages(entries, [older, second], '2026-11-08T10:00:00.000Z'),
    ).toEqual([...entries, second]);
  });

  it('says what triage proposed, the priority first, with what became of each', () => {
    expect(
      triageSentence(
        triage('2026-11-08T10:00:00.000Z', {
          suggestions: [
            {
              id: 's2',
              action: 'addTag',
              value: 'sync',
              tag: { id: 'sync', name: '数据同步' },
              status: 'pending',
              decidedBy: null,
              decidedAt: null,
            },
            {
              id: 's1',
              action: 'setPriority',
              value: 'urgent',
              tag: null,
              status: 'accepted',
              decidedBy: { id: 'u1', name: 'Super Admin' },
              decidedAt: '2026-11-08T10:05:00.000Z',
            },
          ],
        }),
        t,
      ),
    ).toBe(
      'AI 分诊：建议优先级“紧急”（Super Admin 已接受）、标签“数据同步”（待处理）',
    );
    // One outcome for them all is said once.
    expect(
      triageSentence(
        triage('2026-11-08T10:00:00.000Z', {
          suggestions: ['sync', 'urgent'].map((value) => ({
            id: value,
            action: value === 'urgent' ? 'setPriority' : 'addTag',
            value,
            tag:
              value === 'urgent'
                ? null
                : { id: value, name: '数据同步', color: 'blue' },
            status: 'expired',
            decidedBy: null,
            decidedAt: null,
          })),
        }),
        t,
      ),
    ).toBe('AI 分诊（已失效）：建议优先级“紧急”、标签“数据同步”');
    expect(triageSentence(triage('2026-11-08T10:00:00.000Z'), t)).toBe(
      'AI 分诊：判断优先级为“低”，没有需要调整的',
    );
  });

  it('keeps the words before a status one space from it, the full-width colon bringing its own', () => {
    const parts = fieldChangeParts(
      entry('e-1', '2026-11-08T10:00:00.000Z', {
        action: 'statusChanged',
        changes: [{ field: 'status', from: 'open', to: 'done' }],
      }),
      { tags: {}, substatuses: {} } as unknown as EntryRefs,
      'Kim',
      t,
    );
    const lead = parts?.[0] as {
      props: { className?: string; children: string };
    };
    expect(lead.props.children).toBe('Kim 修改了状态：');
    // The colon's own half space stands in for the row's gap.
    expect(lead.props.className).toBe('-mr-1.5');
  });
});
