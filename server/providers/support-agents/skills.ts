// The agents' methods as documents people can read and change. Each ships as ai/skills/<name>/SKILL.md (copied into dist
// by the build) and is put once into the Agents plugin's skill library, where people read and edit it; a run follows the
// library's current version, and the shipped file only when the library has none. A skill says how to do the work; what
// an agent may not do is enforced in code. Each run records the version it followed.
//
// @temporary(nocobase-official): an application cannot ship skills into the library, so they are put there from code
// at start (`provisionSkills`), as NocoITAM does. Replace with the plugin's own mechanism when it has one.

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type { DatabaseConnection } from '@nocobase/db';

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
 * Skills NocoSupport shipped once and no longer does, by the slug they were put into the library under. Nothing follows
 * one any more, so `provisionSkills` takes it out of the library, where it would read as a method still in use.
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
 * Skills that changed their name, old to new. `provisionSkills` renames the one in the library where it is, so it keeps
 * its versions, what it is attached to and whatever people changed in it, and runs go on following the same skill.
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

export type SkillLibrary = Pick<
  Agents['skills'],
  'list' | 'get' | 'create' | 'save' | 'remove'
>;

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

/** The same document under another name: only the `name` of its front matter changes. */
const renamed = (markdown: string, from: string, to: string): string =>
  markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, (front) =>
    front
      .split('\n')
      .map((line) =>
        line.replace(/^name:\s*(['"]?)(.+?)\1\s*$/u, (whole, _quote, name) =>
          name === from ? `name: ${to}` : whole,
        ),
      )
      .join('\n'),
  );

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
 * Puts each shipped skill into the library once, and brings one nobody has edited up to what this release ships. A
 * skill somebody edited, or added under the same name before, stays theirs; one deleted from the library stays deleted.
 * Each skill on its own: one that fails is left for the next start, and nothing here stops the application starting.
 */
export async function provisionSkills(
  library: SkillLibrary,
  connection: DatabaseConnection,
  warn: (message: string, details: Record<string, unknown>) => void,
  now: () => Date = () => new Date(),
): Promise<void> {
  let listed: Awaited<ReturnType<SkillLibrary['list']>> | undefined;
  const bySlug = async (slug: string) => {
    listed ??= await library.list();
    return listed.find((skill) => skill.slug === slug);
  };
  const rowOf = (slug: string) =>
    connection.query
      .selectFrom('supportAgentSkills')
      .selectAll()
      .where('slug', '=', slug)
      .executeTakeFirst();
  /** Takes what this application put in the library under `slug` out of it, with its record. */
  const retire = async (slug: string): Promise<void> => {
    const row = await rowOf(slug);
    // Never put there by this application, or taken out already: nothing of ours to remove.
    if (!row) return;
    // The one this application put there, as it is now: with its versions and what it was attached to. A skill of
    // somebody's own that only shared the name (no shipped hash was ever recorded for it) stays theirs.
    if (typeof row.shippedHash === 'string') {
      const there = await library
        .get(String(row.skillId))
        .then(() => true)
        .catch(() => false);
      if (there) await library.remove(String(row.skillId));
    }
    await connection.query
      .deleteFrom('supportAgentSkills')
      .where('slug', '=', slug)
      .execute();
    listed = undefined;
  };
  // Before anything is put there: a renamed skill must be found under its new name, not put there a second time.
  for (const [from, to] of Object.entries(RENAMED_SKILLS))
    try {
      const row = await rowOf(from);
      if (!row) continue;
      if (await rowOf(to)) {
        // Already there under its new name, as when an earlier start could not rename it: the old one is spent.
        await retire(from);
        continue;
      }
      const current = await library.get(String(row.skillId)).catch(() => null);
      let shippedHash = row.shippedHash;
      // Deleted from the library: left so, and its record moves to the new name so it is not put back.
      if (current) {
        const file = await shippedSkill(to);
        const unedited =
          typeof row.shippedHash === 'string' &&
          sha256(current.content) === row.shippedHash &&
          current.files.length === 0;
        // Nobody's version: what ships now. Somebody's: theirs, under the new name.
        const content = unedited
          ? file.content
          : renamed(current.content, from, to);
        if (content !== current.content)
          await library.save(String(row.skillId), null, {
            content,
            files: unedited
              ? []
              : current.files.map((one) => ({
                  path: one.path,
                  hash: one.hash,
                })),
            note: `Renamed from ${from} to ${to}`,
            expectedRevision: current.version,
          });
        if (unedited) shippedHash = file.hash;
      }
      await connection.query
        .updateTable('supportAgentSkills')
        .set({ slug: to, shippedHash, updatedAt: now() })
        .where('slug', '=', from)
        .execute();
      listed = undefined;
    } catch (error) {
      warn('A support skill could not be renamed in the skill library.', {
        from,
        to,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  for (const slug of SHIPPED_SKILLS)
    try {
      const file = await shippedSkill(slug);
      const row = await connection.query
        .selectFrom('supportAgentSkills')
        .selectAll()
        .where('slug', '=', slug)
        .executeTakeFirst();
      if (!row) {
        const existing = await bySlug(slug);
        let skillId: string;
        let ours: boolean;
        if (existing) {
          // Someone's own under the same name, or another process's a moment ago: ours only if it is what ships.
          const current = await library.get(existing.id);
          skillId = existing.id;
          ours = sha256(current.content) === file.hash;
        } else {
          skillId = (await library.create(null, { content: file.content })).id;
          ours = true;
        }
        await connection.query
          .insertInto('supportAgentSkills')
          .values({
            slug,
            skillId,
            shippedHash: ours ? file.hash : null,
            createdAt: now(),
            updatedAt: now(),
          })
          .execute()
          // Another process recorded it first: its row stands.
          .catch(() => undefined);
        continue;
      }
      let current: Awaited<ReturnType<SkillLibrary['get']>>;
      try {
        current = await library.get(String(row.skillId));
      } catch {
        continue; // Deleted from the library: left so.
      }
      if (row.shippedHash === file.hash) continue;
      const unedited =
        typeof row.shippedHash === 'string' &&
        sha256(current.content) === row.shippedHash &&
        current.files.length === 0;
      if (current.content !== file.content) {
        if (!unedited) continue; // Somebody's version: theirs.
        await library.save(String(row.skillId), null, {
          content: file.content,
          files: [],
          note: 'Updated to the version NocoSupport ships',
          expectedRevision: current.version,
        });
      }
      await connection.query
        .updateTable('supportAgentSkills')
        .set({ shippedHash: file.hash, updatedAt: now() })
        .where('slug', '=', slug)
        .execute();
    } catch (error) {
      warn('A support skill could not be put into the skill library.', {
        slug,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  for (const slug of RETIRED_SKILLS)
    try {
      await retire(slug);
    } catch (error) {
      warn('A retired support skill could not be taken out of the library.', {
        slug,
        error: error instanceof Error ? error.message : String(error),
      });
    }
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
