import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('asks a deployment for no variable, since Studio refuses to deploy until it has every required one', () => {
  const output = execFileSync(
    'pnpm',
    ['nocobase', 'config', 'variables', '--json'],
    {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    },
  );
  const { result } = JSON.parse(output.slice(output.indexOf('{'))) as {
    result: {
      manifest: { variables: { name: string; required: boolean }[] };
    };
  };
  const { variables } = result.manifest;
  expect(variables.map(({ name }) => name)).toContain('TRUSTED_PROXIES');
  // One that has to be set: agree on it, and set it in every Studio, before the release that adds it.
  expect(
    variables.filter(({ required }) => required).map(({ name }) => name),
  ).toEqual([]);
}, 60_000);
