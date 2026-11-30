// The support feature's own settings records: one versioned row per key in `supportSettings`, every saved version
// kept in `supportSettingChanges` (who, when, what it was before). The values are read by the server logic they name
// — never a form over a constant: `reminders` by the reminder sweep and every service term status, `assignment` by
// the auto-assignment of new tickets, `portalImpact` by a ticket submitted in the portal, `portal` by every customer's call to it. A key never saved reads as its defaults, with version 0.

import { randomUUID } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';
import { z } from 'zod';

import { AckTexts } from './acknowledgements.js';

import { parseJson, toDate } from './ticket-rows.js';
import { PRIORITIES } from './values.js';

// When the reminders are sent, for the whole team. Whether a person receives one is their own choice (the notification
// preferences), so there is no team-wide switch: `slaRemindersEnabled` and `taskDueSoonEnabled` were retired, and a
// record that still holds them reads without them (`readSetting`).
export const ReminderSettings = z.strictObject({
  /** A company's service is "expiring", and its owner reminded, this many days before it ends. */
  serviceExpiringDays: z.number().int().min(1).max(180),
  /** A task's owner is told it is due soon this many hours ahead. */
  taskDueSoonHours: z.number().int().min(1).max(168),
});
export type ReminderSettings = z.infer<typeof ReminderSettings>;

export const AssignmentSettings = z.strictObject({
  /** Whether a ticket created without an owner is given one by the assignment rules. */
  enabled: z.boolean(),
});
export type AssignmentSettings = z.infer<typeof AssignmentSettings>;

const ImpactPriority = z.enum(PRIORITIES);
/**
 * The priority a ticket submitted in the portal starts with, by the impact the customer chose; `unsure` when they
 * chose none.
 */
export const PortalImpactSettings = z.strictObject({
  unsure: ImpactPriority,
  self: ImpactPriority,
  team: ImpactPriority,
  business: ImpactPriority,
});
export type PortalImpactSettings = z.infer<typeof PortalImpactSettings>;

/** The customer portal as a whole; each contact's own access still applies while it is on. */
export const PortalSettings = z.strictObject({
  enabled: z.boolean(),
});
export type PortalSettings = z.infer<typeof PortalSettings>;

/**
 * The agents as a whole, and the chat model they use. Saving it records who turned them on, whose word every run then
 * goes on.
 */
export const AgentSettings = z.strictObject({
  enabled: z.boolean(),
  background: z.string().max(4000).default(''),
  model: z
    .strictObject({
      modelService: z.string().min(1).max(255),
      model: z.string().min(1).max(255),
    })
    .nullable(),
  /**
   * Whether triage sets a new ticket's tags and priority, itself: each change is written on the timeline as the
   * agent's and a person is free to take it back. It has no level that waits for a person; a record saved while it
   * had one (`suggest`) reads as on.
   */
  triage: z
    .preprocess(
      (value) => (value === 'suggest' ? 'auto' : value),
      z.enum(['auto', 'off']),
    )
    .default('auto'),
  /**
   * The customer agent, which prepares a reply as soon as a customer writes: off; on trial (`suggest`), where what it
   * prepares waits in the reply box for a person to send, and how much of it goes out unchanged is what earns sending;
   * or sending, where a reply it can rest on the help center goes out marked as an agent's, while `customerTrust`
   * holds. There was a level before the trial, `test`, where what it prepared was only recorded and reached nobody: a
   * draft a person has to send is no risk to show, so a record that says `test` is read as the trial.
   */
  customerAgent: z
    .preprocess(
      (value) => (value === 'test' ? 'suggest' : value),
      z.enum(['off', 'suggest', 'auto']),
    )
    .default('off'),
  /**
   * The name a reply the customer agent sent by itself goes under on the ticket's timeline, as a colleague's goes under
   * theirs; empty, the page's own word for it.
   */
  customerAgentName: z.string().trim().max(40).default(''),
  /** Whether the open tickets are read now and then for one problem reported by several customers, for owners to link. */
  grouping: z.enum(['suggest', 'off']).default('suggest'),
  /** Whether each week's tickets are summed up for the team, and owners told when a company's tickets jump. */
  insights: z.enum(['on', 'off']).default('on'),
  /**
   * Whether a ticket's page says where the ticket stands and what to do next: a summary, and up to three of the
   * actions its page offers, for anyone to take or dismiss. One run writes both, so one switch covers both; the summary
   * had a switch of its own (`summary`) until they were one answer, which
   * `202611200100_merge_agent_summary_into_next_step` folded into this one.
   */
  nextStep: z.enum(['on', 'off']).default('on'),
  /**
   * Whether a new ticket that came from a customer is looked into as it arrives: its company's recent tickets, the
   * knowledge base and linked tasks, written up as an internal note. On unless someone turns it off, as triage and the
   * other things the agents do on a ticket are, though it calls the model for every such ticket: a record that said
   * `off` keeps saying so, and nothing looks into tickets that were already there (it is queued as a ticket is
   * created, and the demo data is imported without the agents).
   */
  investigation: z.enum(['on', 'off']).default('on'),
  /**
   * Whether a colleague may ask for a draft reply on a ticket. It runs only when asked, so it had no switch until
   * someone wanted to keep the team from using it (2026-11-30): off, a ticket offers no Draft reply and the route
   * refuses one. The automatic reply's drafts are its own and stay.
   */
  draft: z.enum(['on', 'off']).default('on'),
  /**
   * Whether advice on filling a knowledge gap may be asked for on the Knowledge gaps page (`adviseGap`). Switched as a
   * draft is (2026-11-30): off, opening a gap asks for nothing and the route refuses.
   */
  gapAdvice: z.enum(['on', 'off']).default('on'),
  /**
   * Whether a colleague may ask the ticket assistant on a ticket: their own conversation, which looks things up and may
   * write notes and tags as them. It ran whenever the agents were on until it had a card of its own (2026-11-30): off,
   * a ticket offers no assistant and asking it is refused.
   */
  assistant: z.enum(['on', 'off']).default('on'),
  /** Whether what customers write in another language than the team's is translated into the team's as it arrives. */
  translate: z.enum(['on', 'off']).default('on'),
  /**
   * The team's working language, a BCP 47 tag: what customers write is translated into it, and every text an agent writes
   * for the team (summaries, triage reasons, next steps, themes) is in it. What goes to a customer is in theirs.
   */
  workingLanguage: z
    .string()
    .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u)
    .default('zh-CN'),
  /**
   * What sending directly needs, read again before every reply: of the latest `sample` drafts a person decided, at least
   * `unchangedPercent` went out as drafted. Below it the agent drafts for a person again until the figures recover.
   */
  customerTrust: z
    .strictObject({
      sample: z.number().int().min(20).max(500),
      unchangedPercent: z.number().int().min(70).max(100),
    })
    .default({ sample: 30, unchangedPercent: 90 }),
});
export type AgentSettings = z.infer<typeof AgentSettings>;

/** The public help center. Off until someone has looked at what the help space holds. */
export const HelpCenterSettings = z.strictObject({
  enabled: z.boolean(),
});
export type HelpCenterSettings = z.infer<typeof HelpCenterSettings>;

/** The public web form. It needs a mailbox, since email is how someone who filled it in hears back. */
export const WebFormSettings = z.strictObject({
  enabled: z.boolean(),
  mailboxId: z.string().min(1).max(36).nullable(),
  /**
   * Whether a ticket made from the form sends whoever filled it in an acknowledgement with its number, from the form's
   * mailbox: the form's own, apart from the mailbox's for mail, which answers people who wrote rather than filled in.
   * On until someone turns it off: whoever filled in the form otherwise hears nothing until a reply.
   */
  acknowledge: z.boolean().default(true),
  /** The one text kept before they were kept per language; read only until the form is saved again. */
  ack: z.string().max(10000).default(''),
  /** Its texts by language, `{{number}}` the ticket's number; one left out is as shipped. */
  acks: AckTexts.default({}),
});
export type WebFormSettings = z.infer<typeof WebFormSettings>;

/**
 * Never accepted by default: programs, scripts and active web content. A web page (`.html`) is accepted, as customers
 * send saved pages and exported reports: it is only ever downloaded, never shown in the page.
 */
export const DEFAULT_BLOCKED_EXTENSIONS = [
  'exe',
  'msi',
  'com',
  'scr',
  'bat',
  'cmd',
  'ps1',
  'vbs',
  'js',
  'jse',
  'wsf',
  'sh',
  'jar',
  'dll',
  'app',
  'dmg',
  'pkg',
  'apk',
  'svg',
  'svgz',
  'php',
  'hta',
];

export const UploadSettings = z.strictObject({
  /** The largest file accepted, in MB. */
  maxFileSizeMb: z.number().int().min(1).max(100),
  /** The most files one record (a message, a note, a ticket, an approval, a company) holds. */
  maxFiles: z.number().int().min(1).max(50),
  /** Lower-case extensions never accepted. */
  blockedExtensions: z
    .array(z.string().regex(/^[a-z0-9]{1,32}$/))
    .max(200)
    .refine((values) => new Set(values).size === values.length, {
      message: 'List each extension once.',
    }),
});
export type UploadSettings = z.infer<typeof UploadSettings>;

export const SETTINGS = {
  reminders: {
    schema: ReminderSettings,
    defaults: {
      serviceExpiringDays: 30,
      taskDueSoonHours: 24,
    } satisfies ReminderSettings,
  },
  assignment: {
    schema: AssignmentSettings,
    defaults: { enabled: true } satisfies AssignmentSettings,
  },
  portalImpact: {
    schema: PortalImpactSettings,
    defaults: {
      unsure: 'normal',
      self: 'normal',
      team: 'high',
      business: 'urgent',
    } satisfies PortalImpactSettings,
  },
  portal: {
    schema: PortalSettings,
    defaults: { enabled: true } satisfies PortalSettings,
  },
  agent: {
    schema: AgentSettings,
    defaults: {
      enabled: false,
      model: null,
      triage: 'auto',
      customerAgent: 'off',
      customerAgentName: '',
      grouping: 'suggest',
      insights: 'on',
      nextStep: 'on',
      investigation: 'on',
      draft: 'on',
      gapAdvice: 'on',
      assistant: 'on',
      translate: 'on',
      workingLanguage: 'zh-CN',
      customerTrust: { sample: 30, unchangedPercent: 90 },
      background: '',
    } satisfies AgentSettings,
  },
  helpCenter: {
    schema: HelpCenterSettings,
    defaults: { enabled: true } satisfies HelpCenterSettings,
  },
  webForm: {
    schema: WebFormSettings,
    defaults: {
      enabled: false,
      mailboxId: null,
      acknowledge: true,
      ack: '',
      acks: {},
    } satisfies WebFormSettings,
  },
  uploads: {
    schema: UploadSettings,
    defaults: {
      maxFileSizeMb: 20,
      maxFiles: 10,
      blockedExtensions: DEFAULT_BLOCKED_EXTENSIONS,
    } satisfies UploadSettings,
  },
} as const;

export type SettingKey = keyof typeof SETTINGS;
export type SettingValues<K extends SettingKey> = z.infer<
  (typeof SETTINGS)[K]['schema']
>;

export interface SettingRecord<K extends SettingKey> {
  readonly key: K;
  readonly values: SettingValues<K>;
  readonly version: number;
  readonly updatedAt: string | null;
  readonly updatedById: string | null;
}

/** The record as saved, merged over its defaults (a value added to the code later reads as its default). */
export async function readSetting<K extends SettingKey>(
  connection: DatabaseConnection,
  key: K,
): Promise<SettingRecord<K>> {
  const row = await connection.query
    .selectFrom('supportSettings')
    .selectAll()
    .where('key', '=', key)
    .executeTakeFirst();
  const { schema, defaults } = SETTINGS[key];
  const stored = parseJson<Record<string, unknown>>(row?.values) ?? {};
  // A record saved by an earlier release may hold a key that has since been retired. The schemas are strict, so such
  // a key would fail the whole record and read it as its defaults, which for the agents means turned off: only the
  // keys the record still has are read.
  const merged = Object.fromEntries(
    Object.entries({ ...defaults, ...stored }).filter(
      ([name]) => name in defaults,
    ),
  );
  const parsed = schema.safeParse(merged);
  return {
    key,
    values: (parsed.success ? parsed.data : defaults) as SettingValues<K>,
    version: row ? Number(row.version) : 0,
    updatedAt: toDate(row?.updatedAt)?.toISOString() ?? null,
    updatedById: typeof row?.updatedById === 'string' ? row.updatedById : null,
  };
}

export type SaveOutcome = 'saved' | 'stale';

/**
 * Saves the complete record against the `version` that was read (0 before the first save), and keeps the version
 * with who saved it and what it replaced. `stale` when someone saved since.
 */
export async function saveSetting<K extends SettingKey>(
  connection: DatabaseConnection,
  key: K,
  values: SettingValues<K>,
  version: number,
  actorId: string,
): Promise<SaveOutcome> {
  return connection.transaction(async (tx) => {
    const current = await readSetting(tx, key);
    if (current.version !== version) return 'stale';
    const now = new Date();
    if (version === 0) {
      try {
        await tx.transaction((savepoint) =>
          savepoint.query
            .insertInto('supportSettings')
            .values({
              key,
              values: JSON.stringify(values),
              updatedById: actorId,
              createdAt: now,
              updatedAt: now,
              version: 1,
            })
            .execute(),
        );
      } catch {
        // Someone saved the first version at the same time.
        return 'stale';
      }
    } else {
      const result = await tx.query
        .updateTable('supportSettings')
        .set({
          values: JSON.stringify(values),
          updatedById: actorId,
          updatedAt: now,
          version: version + 1,
        })
        .where('key', '=', key)
        .where('version', '=', version)
        .execute();
      if (!Number(result.updatedCount ?? 0)) return 'stale';
    }
    await tx.query
      .insertInto('supportSettingChanges')
      .values({
        id: randomUUID(),
        key,
        version: version + 1,
        values: JSON.stringify(values),
        previous: version === 0 ? null : JSON.stringify(current.values),
        actorId,
        at: now,
      })
      .execute();
    return 'saved';
  });
}

export interface SettingChange {
  readonly version: number;
  readonly values: Record<string, unknown>;
  readonly previous: Record<string, unknown> | null;
  readonly actorId: string | null;
  readonly at: string;
}

/** Every saved version of the record, newest first. */
export async function settingHistory(
  connection: DatabaseConnection,
  key: SettingKey,
  limit = 100,
): Promise<SettingChange[]> {
  const rows = await connection.query
    .selectFrom('supportSettingChanges')
    .selectAll()
    .where('key', '=', key)
    .orderBy('version', 'desc')
    .limit(limit)
    .execute();
  return rows.map((row) => ({
    version: Number(row.version),
    values: parseJson<Record<string, unknown>>(row.values) ?? {},
    previous: parseJson<Record<string, unknown>>(row.previous),
    actorId: typeof row.actorId === 'string' ? row.actorId : null,
    at: toDate(row.at)?.toISOString() ?? '',
  }));
}

/** Whether customers may use the portal at all. */
export async function portalEnabled(
  connection: DatabaseConnection,
): Promise<boolean> {
  return (await readSetting(connection, 'portal')).values.enabled;
}

/** The service-expiring window every term status and the reminder sweep use. */
export async function serviceExpiringDays(
  connection: DatabaseConnection,
): Promise<number> {
  return (await readSetting(connection, 'reminders')).values
    .serviceExpiringDays;
}
