// Copies the agents' skills and eval cases (ai/) into dist, where the built server reads them.
import { cpSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const source = resolve('ai');
if (!existsSync(source)) {
  console.error(`Nothing to copy: ${source} does not exist.`);
  process.exit(1);
}
cpSync(source, resolve('dist/ai'), { recursive: true });
