// The UI component check of the development Skill (`scripts/check-ui-components.mjs`), run by `pnpm lint` after
// oxlint so that running lint also checks the controls, styling and validation the frontend rules name.
//
// Only the app owns these built-in pages. The checker also scans local packages with their own primitive directories.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const TEMPLATE_PAGES = new Set(['auth', 'home', 'me', 'settings']);
const CHECKER = 'nocobase-app-development/scripts/check-ui-components.mjs';

const rootIndex = process.argv.indexOf('--root');
const root = path.resolve(
  rootIndex === -1 ? process.cwd() : process.argv[rootIndex + 1],
);

/** The application's synced copy of the Skill first, then the installed `@nocobase/app-skills` package. */
function findChecker() {
  const synced = path.join(root, '.agents/skills', CHECKER);
  if (existsSync(synced)) return synced;
  for (const base of [path.join(root, 'package.json'), import.meta.url]) {
    try {
      const manifest = createRequire(base).resolve(
        '@nocobase/app-skills/package.json',
      );
      const installed = path.join(path.dirname(manifest), 'skills', CHECKER);
      if (existsSync(installed)) return installed;
    } catch {
      // Not installed from here; try the next place.
    }
  }
  return undefined;
}

const pagesDirectory = path.join(root, 'client/pages');
const businessPages = existsSync(pagesDirectory)
  ? readdirSync(pagesDirectory, { withFileTypes: true })
      .filter((entry) => !TEMPLATE_PAGES.has(entry.name))
      .map((entry) => path.join('client/pages', entry.name))
  : [];
const checker = findChecker();
if (!checker) {
  console.error(
    'UI component check: cannot find check-ui-components.mjs. Run `pnpm nocobase skills sync` or install the development dependencies.',
  );
  process.exit(2);
}
const result = spawnSync(
  process.execPath,
  [checker, '--root', root, '--packages', ...businessPages],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
);
process.stderr.write(result.stderr ?? '');
if (result.status !== 0 && result.status !== 1) {
  process.stdout.write(result.stdout ?? '');
  process.exit(result.status ?? 2);
}

// Application change: the pages and packages written before template 3.0.0-beta.11 made this check stricter. Each entry
// is how many findings of one element a file still has. Anything beyond them fails, and so does an entry with fewer
// left, so that the list only shrinks. Never add to it: write new code to the rules.
const knownPath = path.join(root, 'scripts/lint-ui-known.json');
const known = existsSync(knownPath)
  ? JSON.parse(readFileSync(knownPath, 'utf8'))
  : {};
const FINDING = /^(\S+?):\d+:\d+ (?!REVIEW EXCEPTION)(<.+?>|\S+): use /u;
const found = new Map();
const kept = [];
for (const line of (result.stdout ?? '').split('\n')) {
  const match = FINDING.exec(line);
  if (!match) {
    if (line) kept.push(line);
    continue;
  }
  const key = `${match[1]} ${match[2]}`;
  found.set(key, [...(found.get(key) ?? []), line]);
}
if (kept.length) console.log(kept.join('\n'));
let failed = result.status === 1 && found.size === 0;
let accepted = 0;
for (const [key, lines] of found) {
  const allowed = known[key] ?? 0;
  if (lines.length <= allowed) {
    accepted += lines.length;
    continue;
  }
  failed = true;
  console.log(lines.join('\n'));
  if (allowed)
    console.log(`${key}: ${lines.length} findings, ${allowed} known before.`);
}
for (const [key, count] of Object.entries(known)) {
  const left = found.get(key)?.length ?? 0;
  if (left >= count) continue;
  failed = true;
  console.log(
    `scripts/lint-ui-known.json: "${key}" has ${left} left; lower it from ${count}${left ? '' : ' by removing the entry'}.`,
  );
}
if (accepted)
  console.log(
    `${accepted} findings are known from before (scripts/lint-ui-known.json).`,
  );
process.exit(failed ? 1 : 0);
