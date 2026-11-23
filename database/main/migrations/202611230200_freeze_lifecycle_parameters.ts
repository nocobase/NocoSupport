import { createHash } from 'node:crypto';

import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A record now keeps the parameters it was created with, and a definition's parameters are saved as one revision
// holding every group, under the definition's name, where each group was saved under its own key before. Two things
// follow for what is already there:
//
// 1. What administrators saved per group is carried into one revision per definition, so the settings read as they
//    were saved rather than falling back to the defaults. The groups' own revisions are left where they are.
// 2. Every ticket and approval, finished ones too, is given the parameters in force when this runs. They were read
//    as currently saved until now, so these are the values each record was already following; they are marked as
//    supplemented by the upgrade (`origin: 'upgrade'`), not as what the record was created with.
//
// 3. A paused ticket is given when its trigger is next due, as the runtime now writes it on entering the state:
//    the day it was paused plus the days after which a silent ticket closes.
//
// Tasks have no parameters. Everything below is spelled out here: the definitions as they stood at this migration.

const SCOPE = 'default';

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
interface Definition {
  readonly lifecycle: string;
  readonly collection: string;
  /** The groups as saved before, with the fields each holds and its schema version. */
  readonly groups: readonly {
    readonly key: string;
    readonly schemaVersion: number;
    readonly fields: readonly string[];
  }[];
  readonly defaults: Readonly<Record<string, Json>>;
}

const SUPERVISORS: Json = [
  { group: 1, type: 'role', referenceId: 'support-supervisor' },
];
const APPROVAL_ITEMS = [
  'refund',
  'discount',
  'extendService',
  'outOfScope',
  'other',
];

const DEFINITIONS: readonly Definition[] = [
  {
    lifecycle: 'tickets',
    collection: 'tickets',
    groups: [
      { key: 'reopening', schemaVersion: 1, fields: ['reopenWithinDays'] },
      {
        key: 'waitingCustomer',
        schemaVersion: 1,
        fields: ['waitingCustomerEnabled', 'remindAfterDays', 'closeAfterDays'],
      },
    ],
    defaults: {
      reopenWithinDays: 7,
      waitingCustomerEnabled: true,
      remindAfterDays: 3,
      closeAfterDays: 7,
    },
  },
  {
    lifecycle: 'approvals',
    collection: 'approvals',
    groups: [{ key: 'approvers', schemaVersion: 1, fields: APPROVAL_ITEMS }],
    defaults: Object.fromEntries(
      APPROVAL_ITEMS.map((key) => [key, SUPERVISORS]),
    ),
  },
];

/** The store's identity of a head, a version, a selection or a snapshot: a hash of its parts. */
const identity = (...parts: readonly (string | number)[]): string =>
  createHash('sha256').update(JSON.stringify(parts)).digest('hex');

const parse = <T>(value: unknown): T | undefined => {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== 'string') return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return undefined;
  }
};

const chunks = <T>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );

type Query = Parameters<MigrationDefinition['up']>[0]['query'];

interface Saved {
  readonly revision: number;
  readonly values: Record<string, Json>;
  readonly actorId: string;
  readonly at: string;
}

/**
 * A saved revision under a key. Its values are whole in the version: no parameter here is of the kind the store
 * keeps apart as reviewer selections (the approvers are plain values).
 */
async function saved(query: Query, key: string): Promise<Saved | undefined> {
  const head = await query
    .selectFrom('lifecycleParameterHeads')
    .select(['revision'])
    .where('id', '=', identity(SCOPE, key))
    .executeTakeFirst();
  if (!head) return undefined;
  const revision = Number(head.revision);
  const row = await query
    .selectFrom('lifecycleParameterVersions')
    .select(['payload'])
    .where('id', '=', identity(SCOPE, key, revision))
    .executeTakeFirst();
  const payload = parse<{
    values?: Record<string, Json>;
    actorId?: string;
    at?: string;
  }>(row?.payload);
  if (!payload) return undefined;
  return {
    revision,
    values: { ...(payload.values ?? {}) },
    actorId: String(payload.actorId ?? ''),
    at: String(payload.at ?? ''),
  };
}

/** Writes a definition's revision as the store does: its version, then the head that names it current. */
async function writeRevision(
  query: Query,
  definition: Definition,
  revision: number,
  values: Record<string, Json>,
  by: { readonly actorId: string; readonly at: string },
): Promise<void> {
  await query
    .insertInto('lifecycleParameterVersions')
    .values({
      id: identity(SCOPE, definition.lifecycle, revision),
      // JSON columns take the value itself: the query builder writes it as JSON.
      payload: {
        scope: SCOPE,
        group: definition.lifecycle,
        revision,
        schemaVersion: 1,
        values,
        actorId: by.actorId,
        at: by.at,
      },
      selectionCounts: {},
    })
    .execute();
  await query
    .insertInto('lifecycleParameterHeads')
    .values({
      id: identity(SCOPE, definition.lifecycle),
      scope: SCOPE,
      groupKey: definition.lifecycle,
      status: 'current',
      revision,
    })
    .execute();
}

export default defineMigration({
  name: '202611230200_freeze_lifecycle_parameters',
  async up({ query }) {
    const now = new Date().toISOString();
    for (const definition of DEFINITIONS) {
      // 1. One revision per definition. Already there (the migration run again, or saved since): kept as it is.
      let current = await saved(query, definition.lifecycle);
      if (!current) {
        const groups = await Promise.all(
          definition.groups.map((group) =>
            saved(query, group.key),
          ),
        );
        const savedGroups = groups.filter((group): group is Saved =>
          Boolean(group),
        );
        if (savedGroups.length) {
          // Whoever saved last, and when, stands for the carried revision.
          const last = [...savedGroups]
            .sort((a, b) => a.at.localeCompare(b.at))
            .at(-1)!;
          const values: Record<string, Json> = { ...definition.defaults };
          for (const [index, stored] of groups.entries()) {
            if (!stored) continue;
            for (const field of definition.groups[index].fields)
              if (Object.hasOwn(stored.values, field))
                values[field] = stored.values[field];
          }
          await writeRevision(query, definition, 1, values, {
            actorId: last.actorId,
            at: last.at || now,
          });
          current = { revision: 1, values, actorId: last.actorId, at: last.at };
        }
      }

      // 2. Every record without the parameters it runs by gets those in force now.
      const revision = current?.revision ?? 0;
      const values: Record<string, Json> = {
        ...definition.defaults,
        ...(current?.values ?? {}),
      };
      const sources = Object.fromEntries(
        definition.groups.flatMap((group) =>
          group.fields.map((field) => [
            field,
            {
              group: group.key,
              schemaVersion: group.schemaVersion,
              revision,
              origin: 'upgrade',
            },
          ]),
        ),
      );
      const records = await query
        .selectFrom(definition.collection)
        .select(['id'])
        .execute();
      for (const batch of chunks(records, 200)) {
        const ids = new Map(
          batch.map((record) => [
            identity(SCOPE, definition.lifecycle, String(record.id)),
            String(record.id),
          ]),
        );
        const present = await query
          .selectFrom('lifecycleParameterSnapshots')
          .select(['id'])
          .where('id', 'in', [...ids.keys()])
          .execute();
        for (const row of present) ids.delete(String(row.id));
        if (!ids.size) continue;
        await query
          .insertInto('lifecycleParameterSnapshots')
          .values(
            [...ids].map(([id, recordId]) => ({
              id,
              payload: {
                scope: SCOPE,
                lifecycle: definition.lifecycle,
                recordId,
                revision,
                at: now,
                values,
                sources,
              },
            })),
          )
          .execute();
      }

      // 3. Only tickets have a trigger: `closeSilent`, on a paused ticket, after `closeAfterDays`.
      if (definition.lifecycle === 'tickets') {
        const paused = await query
          .selectFrom('tickets')
          .select(['id', 'statusChangedAt'])
          .where('status', '=', 'paused')
          .where('lifecycleDueAt', 'is', null)
          .execute();
        const delay = Number(values.closeAfterDays) * 86_400_000;
        for (const ticket of paused) {
          const since = new Date(ticket.statusChangedAt as string | Date);
          if (Number.isNaN(since.getTime())) continue;
          await query
            .updateTable('tickets')
            .set({ lifecycleDueAt: new Date(since.getTime() + delay) })
            .where('id', '=', ticket.id)
            .execute();
        }
      }
    }
  },
  // Takes back what `up` wrote: the due times, the snapshots it supplemented, told by their origin, and the revision
  // it carried, only while nothing was saved after it. The groups' own revisions were never touched.
  async down({ query }) {
    await query
      .updateTable('tickets')
      .set({ lifecycleDueAt: null })
      .where('lifecycleDueAt', 'is not', null)
      .execute();
    for (const definition of [...DEFINITIONS].reverse()) {
      const records = await query
        .selectFrom(definition.collection)
        .select(['id'])
        .execute();
      for (const batch of chunks(records, 200)) {
        const rows = await query
          .selectFrom('lifecycleParameterSnapshots')
          .select(['id', 'payload'])
          .where(
            'id',
            'in',
            batch.map((record) =>
              identity(SCOPE, definition.lifecycle, String(record.id)),
            ),
          )
          .execute();
        const supplemented = rows
          .filter((row) =>
            Object.values(
              parse<{ sources?: Record<string, { origin?: string }> }>(
                row.payload,
              )?.sources ?? {},
            ).some((source) => source.origin === 'upgrade'),
          )
          .map((row) => String(row.id));
        if (supplemented.length)
          await query
            .deleteFrom('lifecycleParameterSnapshots')
            .where('id', 'in', supplemented)
            .execute();
      }
      const head = await query
        .selectFrom('lifecycleParameterHeads')
        .select(['revision'])
        .where('id', '=', identity(SCOPE, definition.lifecycle))
        .executeTakeFirst();
      if (!head || Number(head.revision) !== 1) continue;
      // Revision 1 is the carried one only where a group had been saved before: otherwise it is a save of its own.
      const before = await Promise.all(
        definition.groups.map((group) =>
          saved(query, group.key),
        ),
      );
      if (!before.some(Boolean)) continue;
      await query
        .deleteFrom('lifecycleParameterVersions')
        .where('id', '=', identity(SCOPE, definition.lifecycle, 1))
        .execute();
      await query
        .deleteFrom('lifecycleParameterHeads')
        .where('id', '=', identity(SCOPE, definition.lifecycle))
        .execute();
    }
  },
});
