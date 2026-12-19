import path from 'node:path';
import { build } from 'vite';
import { afterEach, expect, it, vi } from 'vitest';

import { localeLoaders } from '../../client/lib/locale-loaders.js';
import locales from '../../client/locales/index.js';
import { localePacks } from '../../scripts/locale-packs.js';

afterEach(() => vi.unstubAllGlobals());

it('preserves every application translation, including extension merges and overrides', async () => {
  const root = path.resolve(import.meta.dirname, '../..');
  const output = await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [localePacks(root)],
    build: {
      write: false,
      rollupOptions: {
        input: path.join(root, 'client/locales/index.ts'),
        preserveEntrySignatures: 'strict',
      },
    },
  });
  if ('on' in output || Array.isArray(output))
    throw new Error('Expected a single build');
  const assets = output.output.filter((file) => file.type === 'asset');
  expect(assets).toHaveLength(Object.keys(locales).length);
  for (const [tag, load] of Object.entries(locales)) {
    const file = assets.find((asset) =>
      asset.fileName.includes('translations-' + tag),
    );
    expect(JSON.parse(String(file?.source))).toEqual({
      app: (await load()).default,
    });
  }
});

it('shares one request across namespaces and retries after a failed switch', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(
      Response.json({ app: { title: 'Tickets' }, users: { title: 'Users' } }),
    );
  vi.stubGlobal('fetch', request);
  const app = localeLoaders('app', { en: 'en.json' });
  const users = localeLoaders('users', { en: 'en.json' });
  await expect(app.en!()).rejects.toThrow('503');
  await expect(Promise.all([app.en!(), users.en!()])).resolves.toEqual([
    { default: { title: 'Tickets' } },
    { default: { title: 'Users' } },
  ]);
  expect(request).toHaveBeenCalledTimes(2);
});
