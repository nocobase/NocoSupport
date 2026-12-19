// Code compiled at run time, such as an approval's node pages, imports this application's shared modules through
// shims the build writes (the runtimeModules Vite plugin of @nocobase/dev-config). Each shim must export exactly what
// its component exports, and the packages holding React context or module state must be shared.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import {
  collectSharedModules,
  runtimeModules,
  createRuntimeModulesOutput,
} from '@nocobase/dev-config/vite/runtime-modules';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';

const appRoot = path.resolve(import.meta.dirname, '../..');
const componentsDir = path.join(appRoot, 'client/components/ui');

/** The value names a component file exports, read from its `export { … }` and `export function` statements. */
function sourceExports(source: string): string[] {
  const names = new Set<string>();
  for (const match of source.matchAll(/^export\s*\{([^}]*)\}/gms))
    for (const item of match[1]!.split(',')) {
      const name = item
        .trim()
        .split(/\s+as\s+/)
        .pop()!
        .trim();
      if (name && !name.startsWith('type ')) names.add(name);
    }
  for (const match of source.matchAll(
    /^export\s+(?:async\s+)?(?:function|const|let|class)\s+([A-Za-z_$][\w$]*)/gm,
  ))
    names.add(match[1]!);
  return [...names].sort();
}

describe('runtime modules', () => {
  it('shares every installed component with shims exporting what its source exports', async () => {
    const modules = await collectSharedModules({ appRoot, componentsDir });
    const { manifest } = await createRuntimeModulesOutput({ appRoot, modules });
    const files = (await readdir(componentsDir)).filter((file) =>
      file.endsWith('.tsx'),
    );
    expect(files).toContain('button.tsx');
    await Promise.all(
      files.map(async (file) => {
        const id = `#components/ui/${file.slice(0, -'.tsx'.length)}`;
        const source = await readFile(path.join(componentsDir, file), 'utf8');
        expect({ id, exports: manifest.modules[id]?.exports }).toEqual({
          id,
          exports: sourceExports(source),
        });
      }),
    );
    for (const id of [
      'react',
      'react/jsx-runtime',
      'cn',
      'class-variance-authority',
      '@base-ui/react/popover',
    ])
      expect({
        id,
        shared: (manifest.modules[id]?.exports.length ?? 0) > 0,
      }).toEqual({
        id,
        shared: true,
      });
  }, 60_000);
});

it('keeps the shared component loaders behind one import in the production registry', async () => {
  const result = await build({
    root: appRoot,
    configFile: false,
    logLevel: 'silent',
    plugins: [runtimeModules({ packages: ['react', 'cn'] })],
    build: {
      write: false,
      lib: {
        entry: '/@nocobase/runtime-modules/registry',
        formats: ['es'],
        fileName: 'registry',
      },
      rollupOptions: {
        external: (id) => !id.startsWith('/') && !id.startsWith('\0'),
      },
    },
  });
  const chunks = [result]
    .flat()
    .flatMap((bundle) => bundle.output)
    .filter((file) => file.type === 'chunk');
  const entry = chunks.find((chunk) => chunk.isEntry)!;
  expect(entry.code).toContain('__NB_SHARED__');
  expect(entry.dynamicImports).toHaveLength(1);
  const loaders = chunks.find(
    (chunk) => chunk.fileName === entry.dynamicImports[0],
  );
  expect(loaders?.dynamicImports).toEqual(
    expect.arrayContaining(['react', 'cn']),
  );
});
