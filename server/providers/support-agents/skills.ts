// The agents' methods as documents people can read and change (ai/skills/<name>/SKILL.md, copied into dist by the build).
// A skill says how to do the work; what an agent may not do is enforced in code. Each run records the version it followed.

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILLS_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'ai',
  'skills',
);

export interface Skill {
  readonly text: string;
  readonly version: string;
}

/** A skill that should have shipped did not; asking again will not help. */
export class SkillMissing extends Error {
  override readonly name = 'SkillMissing';
}

const loaded = new Map<string, Skill>();

export async function readSkill(name: string): Promise<Skill> {
  const known = loaded.get(name);
  if (known) return known;
  let raw: string;
  try {
    raw = await readFile(join(SKILLS_DIR, name, 'SKILL.md'), 'utf8');
  } catch {
    throw new SkillMissing(`The skill ${name} is missing.`);
  }
  const skill = {
    text: raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, '').trim(),
    version: createHash('sha256').update(raw).digest('hex').slice(0, 12),
  };
  loaded.set(name, skill);
  return skill;
}
