// The agents' methods as documents people can read and change. Each ships as ai/skills/<name>/SKILL.md (copied into dist
// by the build) and is declared to the Agents plugin at start (`shipSkills`), which keeps it in its skill library, where
// people read and edit it; a run follows the library's current version, and the shipped file only when the library has
// none. A skill says how to do the work; what an agent may not do is enforced in code. Each run records the version it
// followed.

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import {
  type DatabaseConnection,
  isUniqueConstraintViolation,
} from '@nocobase/db';

import manifest from '../../../package.json' with { type: 'json' };

const SKILLS_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'ai',
  'skills',
);

/** Every skill NocoSupport ships, by its name, which is its slug in the library. */
export const SHIPPED_SKILLS = [
  'ticket-triage',
  'reply-draft',
  'auto-reply',
  'ticket-grouping',
  'group-brief',
  'weekly-insight',
  'ticket-assistant',
  'ticket-brief',
  'translation',
  'ticket-investigation',
  'customer-voice',
  'knowledge-gap-advice',
] as const;
export type ShippedSkill = (typeof SHIPPED_SKILLS)[number];

/**
 * Skills NocoSupport shipped once and no longer does, by the name they were in the library under. The plugin takes one
 * nobody changed out of the library, where it would read as a method still in use, and leaves one somebody changed as
 * theirs.
 * `ticket-summary`: a ticket's summary is written with its next step, by `ticket-brief`. `follow-up`: what a done task
 * or a decided approval means for the customer is written by `reply-draft`, as one more thing a draft is written on.
 * `reply-translation`: what the team writes to a customer is translated by `translation`, with what a customer wrote
 * (2026-11-30).
 * `reply-review`: replies are no longer reviewed after sending (2026-11-30), since the same model reviewing what it sent
 * could not check the reply against its sources and shared its blind spots.
 */
export const RETIRED_SKILLS = [
  'ticket-summary',
  'follow-up',
  'reply-translation',
  'reply-review',
] as const;

/**
 * Skills that changed their name before the plugin kept the shipped ones (2026-12-24), old to new, for an installation
 * upgrading from a release that put them there itself: the library's skill is handed to the plugin under its new name,
 * so it keeps its versions, what it is attached to and whatever people changed in it. Add none: the plugin has no
 * renaming, so a skill renamed from now on is a new one, with its old name in `RETIRED_SKILLS`.
 * `next-step` became `ticket-brief` when it began to write the ticket's summary too, and `group-description` became
 * `group-brief` when it began to judge the group's name with what its tickets share. `customer-reply` became
 * `auto-reply` to be named as its card is, Automatic reply (2026-11-30). `message-translation` became `translation`
 * when it took in `reply-translation`, translating both ways with one set of rules (2026-11-30).
 */
export const RENAMED_SKILLS: Readonly<Record<string, ShippedSkill>> = {
  'next-step': 'ticket-brief',
  'group-description': 'group-brief',
  'customer-reply': 'auto-reply',
  'message-translation': 'translation',
};

type ShippedSkillResult = Awaited<
  ReturnType<Agents['skills']['declareShipped']>
>[number];

export type SkillLibrary = Pick<Agents['skills'], 'list' | 'get'>;

export interface Skill {
  readonly text: string;
  /** `v<n>`, the library's version it is; else the first characters of the shipped file's hash. */
  readonly version: string;
  /** The versions of the skills read after it (`customer-voice`), as `version` says its own. */
  readonly withVersions?: readonly string[];
}

/**
 * The version an evaluation records of what it followed: the skill's own, then each read after it, joined by `+`
 * (`v8+v3`), so a change to `customer-voice` shows in the version and not in the hash alone.
 */
export function evaluatedVersion(skill: Skill): string {
  return [skill.version, ...(skill.withVersions ?? [])].join('+');
}

/** A skill that should have shipped did not; asking again will not help. */
export class SkillMissing extends Error {
  override readonly name = 'SkillMissing';
}

const sha256 = (text: string): string =>
  createHash('sha256').update(text).digest('hex');

/** Without its front matter, which names and describes it for the library. */
const bodyOf = (markdown: string): string =>
  markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, '').trim();

const shipped = new Map<string, { content: string; hash: string }>();

/** The SKILL.md this release ships, as written: it does not change while the process runs. */
export async function shippedSkill(
  name: string,
): Promise<{ content: string; hash: string }> {
  const known = shipped.get(name);
  if (known) return known;
  let content: string;
  try {
    content = await readFile(join(SKILLS_DIR, name, 'SKILL.md'), 'utf8');
  } catch {
    throw new SkillMissing(`The skill ${name} is missing.`);
  }
  const file = { content, hash: sha256(content) };
  shipped.set(name, file);
  return file;
}

/** How anything written to a customer reads and what it may say: one document every such skill is read with. */
export const CUSTOMER_VOICE = 'customer-voice' satisfies ShippedSkill;

/**
 * The skills whose answer is addressed to a customer: a draft for a colleague, and the agent's own reply. Each says
 * what is its own, when to hand over or what to do with an investigation, and is read with `customer-voice` after it,
 * so what a customer is told follows one set of rules whatever the skill could read.
 */
export const CUSTOMER_FACING_SKILLS: ReadonlySet<string> = new Set([
  'reply-draft',
  'auto-reply',
] satisfies ShippedSkill[]);

/**
 * The method a run follows: the library's current version of the skill, read afresh so an edit counts at once; the
 * shipped file when there is no library, the skill was never put there or was deleted from it, or it cannot be read.
 * A customer-facing skill is followed by `customer-voice`; its version stays its own.
 */
export async function readSkill(
  name: string,
  from?: {
    readonly library: SkillLibrary | undefined;
    readonly connection: DatabaseConnection;
  },
): Promise<Skill> {
  const skill = await readOne(name, from);
  if (!CUSTOMER_FACING_SKILLS.has(name)) return skill;
  const voice = await readOne(CUSTOMER_VOICE, from);
  return {
    text: `${skill.text}\n\n${voice.text}`,
    version: skill.version,
    withVersions: [voice.version],
  };
}

async function readOne(
  name: string,
  from?: {
    readonly library: SkillLibrary | undefined;
    readonly connection: DatabaseConnection;
  },
): Promise<Skill> {
  if (from?.library) {
    const row = await from.connection.query
      .selectFrom('supportAgentSkills')
      .select('skillId')
      .where('slug', '=', name)
      .executeTakeFirst()
      .catch(() => undefined);
    if (row)
      try {
        const current = await from.library.get(String(row.skillId));
        return {
          text: bodyOf(current.content),
          version: `v${current.version}`,
        };
      } catch {
        // Deleted, or the library cannot be read: what shipped.
      }
  }
  const file = await shippedSkill(name);
  return { text: bodyOf(file.content), version: file.hash.slice(0, 12) };
}

/** The text of each library skill's version last read in full: a version never changes once written. */
const libraryTexts = new Map<string, { version: number; text: string }>();

/**
 * A library version's text as `library.get` gives it, from the stored `content`: the library delivers it with its front
 * matter set (`deliveredMarkdown`), and only the body after that is read, so the body of what is stored is the same.
 */
const storedBodyOf = (content: string): string =>
  content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/u, '').trim();

/**
 * Several skills at once, each as `readSkill` reads it, in one query however many are asked for and whether or not
 * read before: each name's library skill with its current version's text, joined from the Agents plugin's skill
 * tables (`agSkills`, `agSkillVersions`), which `SkillLibrary` reads only one skill at a time. Should that query fail,
 * as it would if the plugin stored its skills otherwise, each is read through the library as before. For lists that
 * name many skills, such as the eval sets'.
 */
export async function readSkills(
  names: readonly string[],
  from?: {
    readonly library: SkillLibrary | undefined;
    readonly connection: DatabaseConnection;
  },
): Promise<Map<string, Skill>> {
  const wanted = [
    ...new Set(
      names.flatMap((name) =>
        CUSTOMER_FACING_SKILLS.has(name) ? [name, CUSTOMER_VOICE] : [name],
      ),
    ),
  ];
  const library = from?.library;
  const read = new Map<string, Skill>();
  if (library && wanted.length) {
    const joined = await (async () =>
      from.connection.query
        .selectFrom('supportAgentSkills as a')
        .innerJoin('agSkills as s', 's.id', 'a.skillId')
        .leftJoin('agSkillVersions as v', (join) =>
          join
            .onRef('v.skillId', '=', 's.id')
            .onRef('v.version', '=', 's.currentVersion'),
        )
        .select(['a.slug', 's.id', 's.currentVersion', 'v.content'])
        .where('a.slug', 'in', wanted)
        .execute())().catch(() => undefined);
    if (joined)
      for (const row of joined) {
        // A skill without its current version is read as `readSkill` reads one the library cannot give: what shipped.
        if (typeof row.content !== 'string') continue;
        const version = Number(row.currentVersion);
        const text = storedBodyOf(row.content);
        libraryTexts.set(String(row.id), { version, text });
        read.set(String(row.slug), { text, version: `v${version}` });
      }
    else await readThroughLibrary(library, from.connection, wanted, read);
  }
  await Promise.all(
    wanted
      .filter((name) => !read.has(name))
      .map(async (name) => {
        const file = await shippedSkill(name);
        read.set(name, {
          text: bodyOf(file.content),
          version: file.hash.slice(0, 12),
        });
      }),
  );
  return new Map(
    names.map((name) => {
      const skill = read.get(name)!;
      if (!CUSTOMER_FACING_SKILLS.has(name)) return [name, skill];
      const voice = read.get(CUSTOMER_VOICE)!;
      return [
        name,
        {
          text: `${skill.text}\n\n${voice.text}`,
          version: skill.version,
          withVersions: [voice.version],
        },
      ];
    }),
  );
}

/**
 * The version an installation runs of a shipped skill when what it runs is what shipped, as a run's `skillVersion`
 * names it; null when somebody has edited it. For what was recorded from a run of the shipped skill elsewhere (the demo's
 * summaries), so it reads as written with the method this installation follows rather than out of date by its number.
 */
export async function shippedVersion(
  name: ShippedSkill,
  from?: {
    readonly library: SkillLibrary | undefined;
    readonly connection: DatabaseConnection;
  },
): Promise<string | null> {
  const [current, file] = await Promise.all([
    readOne(name, from),
    shippedSkill(name),
  ]);
  return current.text === bodyOf(file.content) ? current.version : null;
}

/**
 * Declares the shipped skills to the Agents plugin, which adds the new ones, brings one nobody changed up to this
 * release, and leaves one somebody changed, renamed or deleted, offering them the newer version on the Skills page.
 * `supportAgentSkills` keeps which library skill each name is, which a run reads its method by.
 *
 * A row with a `shippedHash` is a skill an earlier release put in the library itself: its id is handed over, which the
 * plugin reads only the first time a name is declared. One without is somebody's own under the same name, which stays
 * theirs and is followed all the same, or a skill the plugin put there.
 */
export async function shipSkills(
  library: Pick<Agents['skills'], 'list' | 'declareShipped'>,
  connection: DatabaseConnection,
  {
    version = manifest.version,
    directory = SKILLS_DIR,
    now = () => new Date(),
  }: {
    readonly version?: string;
    readonly directory?: string;
    readonly now?: () => Date;
  } = {},
): Promise<ShippedSkillResult[]> {
  const rows = new Map(
    (
      await connection.query
        .selectFrom('supportAgentSkills')
        .select(['slug', 'skillId', 'shippedHash'])
        .execute()
    ).map((row) => [String(row.slug), row]),
  );
  const retired: string[] = [...RETIRED_SKILLS];
  for (const [from, to] of Object.entries(RENAMED_SKILLS)) {
    const row = rows.get(from);
    if (!row) continue;
    if (rows.has(to)) {
      // There under its new name already, as when an earlier start could not rename it: the old one is spent.
      retired.push(from);
      continue;
    }
    await connection.query
      .updateTable('supportAgentSkills')
      .set({ slug: to, updatedAt: now() })
      .where('slug', '=', from)
      .execute();
    rows.delete(from);
    rows.set(to, { ...row, slug: to });
  }
  const results = await library.declareShipped({
    app: { id: 'nocosupport', name: 'NocoSupport' },
    version,
    directory,
    names: SHIPPED_SKILLS,
    previousIds: Object.fromEntries(
      [...rows].flatMap(([slug, row]) =>
        typeof row.shippedHash === 'string'
          ? [[slug, String(row.skillId)]]
          : [],
      ),
    ),
    retired,
  });
  let listed: Awaited<ReturnType<SkillLibrary['list']>> | undefined;
  for (const { name, outcome, skillId } of results) {
    const row = rows.get(name);
    if (retired.includes(name)) {
      // Nothing follows it any more, whether it left the library or stayed as somebody's own.
      if (row && outcome !== 'skipped')
        await connection.query
          .deleteFrom('supportAgentSkills')
          .where('slug', '=', name)
          .execute();
      continue;
    }
    // Somebody's own under the name is followed too, from the first start that finds it.
    const id =
      outcome === 'nameTaken' && !row
        ? (listed ??= await library.list()).find((one) => one.slug === name)?.id
        : skillId;
    if (!id || id === row?.skillId) continue;
    await (
      row
        ? connection.query
            .updateTable('supportAgentSkills')
            .set({ skillId: id, shippedHash: null, updatedAt: now() })
            .where('slug', '=', name)
            .execute()
        : connection.query
            .insertInto('supportAgentSkills')
            .values({
              slug: name,
              skillId: id,
              shippedHash: null,
              createdAt: now(),
              updatedAt: now(),
            })
            .execute()
    ).catch((error: unknown) => {
      // Another process starting beside this one recorded it first: its row stands.
      if (!isUniqueConstraintViolation(error)) throw error;
    });
  }
  return results;
}

/** `readSkills` through the library's own reads: ids and versions in one query each, the text of a version not read before. */
async function readThroughLibrary(
  library: SkillLibrary,
  connection: DatabaseConnection,
  wanted: readonly string[],
  read: Map<string, Skill>,
): Promise<void> {
  const rows = await connection.query
    .selectFrom('supportAgentSkills')
    .select(['slug', 'skillId'])
    .where('slug', 'in', wanted)
    .execute()
    .catch(() => []);
  const idOf = new Map(
    rows.map((row) => [String(row.slug), String(row.skillId)]),
  );
  const current = new Map(
    (await library.list([...idOf.values()]).catch(() => [])).map((skill) => [
      skill.id,
      skill.version,
    ]),
  );
  await Promise.all(
    [...idOf].map(async ([name, id]) => {
      const version = current.get(id);
      // Deleted from the library: what shipped.
      if (version === undefined) return;
      let known = libraryTexts.get(id);
      if (known?.version !== version)
        try {
          const detail = await library.get(id);
          known = { version: detail.version, text: bodyOf(detail.content) };
          libraryTexts.set(id, known);
        } catch {
          return;
        }
      read.set(name, { text: known.text, version: `v${known.version}` });
    }),
  );
}
