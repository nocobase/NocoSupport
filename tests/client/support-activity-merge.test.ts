import { describe, expect, it } from 'vitest';

import {
  type MergedEntry,
  mergeFieldChanges,
} from '../../client/pages/support/tickets/detail/activity-merge.js';
import type { Entry } from '../../client/pages/support/tickets/types.js';

let sequence = 0;
const at = (minute: number) =>
  new Date(Date.UTC(2026, 10, 18, 10, minute)).toISOString();
const change = (
  action: string,
  minute: number,
  changes: Entry['changes'],
  over: Partial<Entry> = {},
): Entry =>
  ({
    id: `e-${++sequence}`,
    ticketId: 't-1',
    at: at(minute),
    type: 'activity',
    actorType: 'person',
    actorId: 'u-1',
    actor: { id: 'u-1', name: 'Li Lei' },
    content: null,
    action,
    changes,
    customerVisible: false,
    ...over,
  }) as Entry;
const note = (minute: number): Entry =>
  ({ ...change('created', minute, null), type: 'note' }) as Entry;

const participants = (
  minute: number,
  from: string[],
  to: string[],
  over: Partial<Entry> = {},
) =>
  change(
    'participantsChanged',
    minute,
    [{ field: 'participantIds', from, to }],
    over,
  );
const status = (minute: number, from: string, to: string) =>
  change('statusChanged', minute, [{ field: 'status', from, to }]);

describe('a run of changes to one field', () => {
  it('reads participants added one after another as one addition', () => {
    const merged = mergeFieldChanges([
      participants(0, [], ['a']),
      participants(1, ['a'], ['a', 'b']),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0].changes).toEqual([
      { field: 'participantIds', from: [], to: ['a', 'b'] },
    ]);
  });

  it('keeps each status a run passed through, even one that comes back to where it began', () => {
    const run = [status(0, 'paused', 'open'), status(1, 'open', 'paused')];
    const merged = mergeFieldChanges(run) as MergedEntry[];
    expect(merged).toHaveLength(1);
    expect(merged[0].merged).toEqual(run);
  });

  it('keeps participants that come back to where they began apart', () => {
    const run = [participants(0, [], ['a']), participants(1, ['a'], [])];
    expect(mergeFieldChanges(run)).toEqual(run);
  });

  it('keeps apart what something else came between, another person made, or came more than ten minutes later', () => {
    const between = [
      participants(0, [], ['a']),
      note(1),
      participants(2, ['a'], ['a', 'b']),
    ];
    expect(mergeFieldChanges(between)).toHaveLength(3);
    const others = [
      participants(0, [], ['a']),
      participants(1, ['a'], ['a', 'b'], { actorId: 'u-2' }),
    ];
    expect(mergeFieldChanges(others)).toHaveLength(2);
    const later = [
      participants(0, [], ['a']),
      participants(11, ['a'], ['a', 'b']),
    ];
    expect(mergeFieldChanges(later)).toHaveLength(2);
  });

  it('starts a new line once a run has lasted ten minutes, however close each change is to the last', () => {
    const merged = mergeFieldChanges([
      status(0, 'open', 'paused'),
      status(4, 'paused', 'open'),
      status(8, 'open', 'done'),
      status(12, 'done', 'open'),
      status(15, 'open', 'paused'),
    ]) as MergedEntry[];
    expect(merged.map((entry) => entry.merged?.length ?? 1)).toEqual([3, 2]);
  });

  it('tells tags put on and taken off at once as two lines, added first', () => {
    const lines = mergeFieldChanges([
      change('tagsChanged', 0, [
        { field: 'tagIds', from: ['workflow'], to: ['modeling'] },
      ]),
    ]);
    expect(
      lines.map((line) => [line.id.endsWith(':removed'), line.changes]),
    ).toEqual([
      [
        false,
        [{ field: 'tagIds', from: ['workflow'], to: ['workflow', 'modeling'] }],
      ],
      [
        true,
        [{ field: 'tagIds', from: ['workflow', 'modeling'], to: ['modeling'] }],
      ],
    ]);
  });

  it('leaves the changes of an agent and of an assignment rule as they are', () => {
    const agent = [
      status(0, 'open', 'paused'),
      status(1, 'paused', 'done'),
    ].map((entry) => ({ ...entry, actorType: 'agent' as const }));
    expect(mergeFieldChanges(agent)).toHaveLength(2);
    const rule = [
      change('assigned', 0, [
        { field: 'ownerId', from: null, to: 'a' },
        { field: 'assignmentRuleId', from: null, to: 'r-1' },
      ]),
      change('assigned', 1, [{ field: 'ownerId', from: 'a', to: 'b' }]),
    ];
    expect(mergeFieldChanges(rule)).toHaveLength(2);
  });
});

describe('merging a ticket into another', () => {
  const closing = (minute: number, over: Partial<Entry> = {}) =>
    change(
      'statusChanged',
      minute,
      [
        { field: 'status', from: 'open', to: 'done' },
        { field: 'substatusId', from: 's-open', to: 's-closed' },
      ],
      over,
    );
  const merged = (minute: number) =>
    change('merged', minute, [
      { field: 'mergedIntoId', from: 't-1', to: 't-2' },
      { field: 'otherNumber', from: null, to: 58 },
    ]);

  it('leaves out the closing the merge made, which its own line says', () => {
    const shown = mergeFieldChanges([note(0), closing(5), merged(5)]);
    expect(shown.map((entry) => entry.action)).toEqual(['created', 'merged']);
  });

  it('keeps a status a person changed earlier, or someone else changed', () => {
    expect(
      mergeFieldChanges([closing(1), merged(5)]).map((entry) => entry.action),
    ).toEqual(['statusChanged', 'merged']);
    expect(
      mergeFieldChanges([closing(5, { actorId: 'u-2' }), merged(5)]).map(
        (entry) => entry.action,
      ),
    ).toEqual(['statusChanged', 'merged']);
  });
});
