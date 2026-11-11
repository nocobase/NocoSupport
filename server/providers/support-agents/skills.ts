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
  'ticket-summary',
  'reply-draft',
  'customer-reply',
  'follow-up',
  'ticket-grouping',
  'reply-review',
  'weekly-insight',
  'ticket-assistant',
  'next-step',
  'message-translation',
] as const;
export type ShippedSkill = (typeof SHIPPED_SKILLS)[number];

/** Which skill each capability follows, the assistant's conversations included. */
export const SKILL_OF = {
  triage: 'ticket-triage',
  summary: 'ticket-summary',
  draft: 'reply-draft',
  reply: 'customer-reply',
  followUp: 'follow-up',
  grouping: 'ticket-grouping',
  review: 'reply-review',
  insight: 'weekly-insight',
  nextStep: 'next-step',
  translate: 'message-translation',
  assistant: 'ticket-assistant',
} as const satisfies Record<string, ShippedSkill>;

export type SkillLibrary = Pick<
  Agents['skills'],
  'list' | 'get' | 'create' | 'save'
>;

export interface Skill {
  readonly text: string;
  /** `v<n>`, the library's version it is; else the first characters of the shipped file's hash. */
  readonly version: string;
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

/**
 * The method a run follows: the library's current version of the skill, read afresh so an edit counts at once; the
 * shipped file when there is no library, the skill was never put there or was deleted from it, or it cannot be read.
 */
export async function readSkill(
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
}

/** Each shipped skill as the library holds it, for the Agent settings to name and link. */
export async function librarySkills(
  library: SkillLibrary | undefined,
  connection: DatabaseConnection,
): Promise<
  {
    readonly slug: ShippedSkill;
    readonly skillId: string | null;
    readonly version: number | null;
    /** Changed in the library since NocoSupport last put it there, or someone's own. */
    readonly edited: boolean;
  }[]
> {
  const rows = await connection.query
    .selectFrom('supportAgentSkills')
    .selectAll()
    .execute();
  return Promise.all(
    SHIPPED_SKILLS.map(async (slug) => {
      const row = rows.find((item) => item.slug === slug);
      if (!row || !library)
        return { slug, skillId: null, version: null, edited: false };
      try {
        const current = await library.get(String(row.skillId));
        return {
          slug,
          skillId: String(row.skillId),
          version: current.version,
          edited:
            row.shippedHash === null ||
            sha256(current.content) !== row.shippedHash,
        };
      } catch {
        return { slug, skillId: null, version: null, edited: false };
      }
    }),
  );
}
