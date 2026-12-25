import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { createNodeVitestConfig } from '@nocobase/dev-config/vitest/node';
import { createReactVitestConfig } from '@nocobase/dev-config/vitest/react';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('.', import.meta.url));

// Application change (Support, 2026-12-10): NOCOBASE_TEST_DB_DIALECT=postgres or mysql runs the server tests on a
// database server (.agents/rules/databases.md), where each test application's migrations and a demo import take far
// longer than on SQLite: longer than the preset's 30 seconds.
const dialect = process.env.NOCOBASE_TEST_DB_DIALECT?.trim();
const serverTimeouts =
  dialect && dialect !== 'sqlite'
    ? { testTimeout: 300_000, hookTimeout: 300_000 }
    : {};

// Application change (Support, 2026-12-17): the local plugins under packages/ keep their tests in their own tests/
// directory and say how they run in their own vitest.config.ts. Each plugin's projects run here too, under the plugin's
// directory and named `<package directory>/<its project>`, so `pnpm test` and CI cover every plugin, a plugin added
// later included, while `pnpm --filter <package> test` still runs one plugin alone. A package without a vitest.config.ts
// has no tests to run. See .agents/rules/workspace.md.
type ProjectConfig = { root?: string; test?: { name?: string } };
const packagesDirectory = join(root, 'packages');
const packageProjects = existsSync(packagesDirectory)
  ? (
      await Promise.all(
        readdirSync(packagesDirectory, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map(async (entry) => {
            const packageRoot = join(packagesDirectory, entry.name);
            const configFile = join(packageRoot, 'vitest.config.ts');
            if (!existsSync(configFile)) return [];
            const config = (await import(pathToFileURL(configFile).href))
              .default as { test?: { projects?: ProjectConfig[] } };
            return (config.test?.projects ?? []).map((project) => ({
              ...project,
              root: packageRoot,
              test: {
                ...project.test,
                root: packageRoot,
                name: `${entry.name}/${project.test?.name ?? 'tests'}`,
              },
            }));
          }),
      )
    ).flat()
  : [];

export default defineConfig({
  test: {
    root,
    projects: [
      createNodeVitestConfig({
        test: {
          root,
          name: 'node',
          include: ['tests/{server,database,cli,project}/**/*.test.{ts,tsx}'],
          ...serverTimeouts,
          setupFiles: [
            './tests/setup/foundation-scan.ts',
            './tests/setup/sqlite.ts',
            './tests/setup/migrated-database.ts',
            './tests/setup/password-hashes.ts',
          ],
        },
      }),
      createReactVitestConfig({
        test: {
          root,
          name: 'client',
          environment: './tests/setup/application-environment.ts',
          include: ['tests/client/**/*.test.{ts,tsx}'],
          setupFiles: [
            './tests/setup/client-config.ts',
            './tests/setup/sqlite.ts',
            './tests/setup/migrated-database.ts',
            './tests/setup/password-hashes.ts',
            './tests/setup/foundation-scan.ts',
          ],
          server: {
            deps: {
              // Keep the fixture, application and plugin clients in the same React/router context.
              // Server and shared modules stay external to preserve their service identities.
              inline: [
                /@nocobase\/app-testing\/(?:dist\/)?src\/client\//u,
                /@nocobase\/app-client\//u,
                /@[^/]+\/app-plugin-[^/]+\/(?:dist\/)?client\//u,
              ],
            },
          },
        },
      }),
      ...packageProjects,
    ],
    // Test files run in parallel: every test application gets its own temporary directory and database from @nocobase/app-testing, and each file runs in its own process.
    // Only the directories above and the local plugins' tests/ contain Vitest suites. Playwright has its own runner.
    // Keep the command usable if an application intentionally removes all scaffold tests.
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      reportsDirectory: './coverage',
      reporter: ['text', 'html'],
    },
  },
});
