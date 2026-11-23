import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const skills = path.resolve(
  fileURLToPath(new URL('.', import.meta.url)),
  '../../ai/skills',
);

/**
 * A shipped skill is written in English only, its examples included: the agents write in whatever language the team
 * and the customer use, and an example in one of them teaches that language's words as if they were the rule. What a
 * skill must say about a language it says in English ("a note in Chinese has its headings in Chinese").
 */
it('keeps every shipped skill free of Chinese, Japanese and Korean text', () => {
  const found = readdirSync(skills).flatMap((slug) =>
    readFileSync(path.join(skills, slug, 'SKILL.md'), 'utf8')
      .split('\n')
      .flatMap((line, index) =>
        /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u{3001}-\u{303F}\u{FF00}-\u{FFEF}]/u.test(
          line,
        )
          ? [`${slug}/SKILL.md:${index + 1}: ${line.trim().slice(0, 80)}`]
          : [],
      ),
  );
  expect(found).toEqual([]);
});
