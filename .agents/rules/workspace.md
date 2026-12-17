# Internal workspace packages

The application stays at the workspace root: keep `client/`, `server/`, `cli/`, `database/`, configuration and storage here. New projects declare `packages/*` in their root `pnpm-workspace.yaml`; an existing project adds that pattern while preserving its other workspace and install settings. Run one `pnpm install` at the application root and commit its shared lockfile. Do not create another workspace or lockfile inside a child package.

Use ordinary packages for shared types, utilities or UI. Application-specific pages, routes and migrations still belong in the application. A package boundary does not require publishing or plugin registration. Read [workspace package contracts](../skills/nocobase-app-development/references/dependencies.md#internal-workspace-packages) before adding one, and use the [runnable example](../skills/nocobase-app-development/references/internal-package-example.md) for configuration, application imports and declaration watching.

`pnpm dev`, `pnpm build` and `pnpm build --tar` still run from this directory. `pnpm check` first runs each internal package's `check` script, then checks the application; a missing or empty package `check` script fails before any package checks run. An application with no internal packages succeeds. The root Oxlint and Prettier configurations exclude `packages/`, because every package owns its TypeScript, lint and formatting configuration. Run a package's `fix` with `pnpm --filter <package-name> fix`.

Keep internal package directories, workspace patterns and `workspace:` dependencies when merging a newer template. Template upgrades evolve the root application; they do not recreate its internal packages.

## Plugin tests run with the application's

A local plugin keeps its tests in its own `tests/` directory and says how they run in its own `vitest.config.ts`, as the plugin template generates it. The root `vitest.config.ts` reads every `packages/*/vitest.config.ts` and adds the plugin's projects under the plugin's directory, named `<package directory>/<its project>` (`app-plugin-slack/node`, `app-plugin-slack/client`), so `pnpm test`, CI and a release run them with the application's tests. A plugin added later needs nothing more; a package without a `vitest.config.ts` has no tests to run. `pnpm --filter <package-name> test` still runs one plugin alone, `pnpm exec vitest run --project 'app-plugin-*'` runs all of them, and `--project node` or `--project client` still selects only the application's tests. Change how a plugin's tests run in its own config, never in the root one.

## Dev server file access

`vite.config.ts` sets `server.fs.deny` so the dev server never serves `storage/` (the SQLite database, uploaded files, saved sign-in sessions), `config.yml` / `config.*.yml`, SQLite files or the `nocosolution/` clone. The template's Vite preset sets no deny list, and Vite otherwise serves any file under the app root to anyone who can reach the dev port. Keep this list when merging a newer template, and add to it when the app starts keeping other secrets under its root.

## Tests skip the Foundation source scan

`tests/setup/foundation-scan.ts` is an application change for this application's size. From `@nocobase/app-plugin-foundation` 0.1.0-beta.13 the first start of a database scans the whole source tree with the TypeScript parser on the main thread, and closing the application waits for it, which cost each test application about 70 seconds here. No option turns it off, so the setup file overrides the plugin's provider `start` in tests only. Recheck on upgrade whether a newer plugin makes it unnecessary. Outside tests the same scan freezes a source checkout's server for about a minute the first time a database starts on a NocoBase kernel version; a built deployment reads `dist/server/foundation-modules.json` instead.
