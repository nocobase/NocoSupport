# AGENTS.md

Read the owning App's `AGENTS.md` and `<app-root>/.agents/skills/nocobase-app-plugin-development/SKILL.md` by path before implementation. The Skill comes from the App's installed `@nocobase/app-skills`; do not install a global copy or edit synchronized output. If missing, check the installed package and App upgrade guidance. In the NocoBase source repository, read the same Skill at `packages/app/app-skills/skills/nocobase-app-plugin-development/SKILL.md` and the repository's `.agents/rules/plugin-development.md`.

This is a NocoBase application plugin. It may live in an application workspace or be published for other applications. Use the host application’s public contracts and keep plugin implementation separate from application composition.

Editable UI is maintained in the UI Library. Install its components and blocks into this plugin's `client/` when needed; do not create a plugin-owned `registry/` or publish Registry recipes. Keep plugin runtime contracts in public exports and document the UI Library items consumers can install.

## Adding a dependency

Client imports use the package-local `#components/*`, `#hooks/*`, `#lib/*` and `#extensions/*` mappings in `package.json#imports`. Development resolves sources; the default targets resolve `dist/client`, and `publishConfig.imports` makes all published conditions resolve that compiled tree. Keep `components.json` prefixes aligned and add exact index mappings for directory entry points. Stable relative imports with `.js` extensions also work.

Where a package goes depends on who has to resolve the import, and there are three different answers.

| The import is reached from                  | Declare it in      |
| ------------------------------------------- | ------------------ |
| `server/` or `database/`, at runtime        | `dependencies`     |
| `client/`, as a value import                | `peerDependencies` |
| Tests, build scripts, or `import type` only | `devDependencies`  |

In the NocoBase source repository, `pnpm deps:check` enforces the server row. In an application workspace, run the plugin checks and the consuming application build.

### Why the client row is different

**A deployed server resolves its imports at runtime.** An application's `pnpm build` generates `dist/package.json` from `dependencies` and installs from it. A server import declared only as a devDependency resolves in every development checkout and is absent exactly once — on the deployed server, as a bare `Cannot find package` naming nothing that points back at this manifest.

**An installing application resolves your client imports at build time.** Your `client/` is not bundled by this plugin: `build` is `tsc`, so `dist/client/*.js` keeps its bare imports and the application's Vite build resolves them. That application has only what the published manifest declares, and npm does not publish `devDependencies` — so a client import left there fails with `Could not resolve "…"`. It will not fail here, because a workspace install links every devDependency into this plugin's own `node_modules`, which is why this mistake reaches a registry before anyone sees it.

**But that same server never requires a browser package.** Declaring one as a `dependency` would install it into every deployment, where nothing loads it.

`peerDependencies` is what satisfies both: the application installs one shared copy for its Vite build, while a deployment sets `autoInstallPeers: false` and installs none of them. One declaration is enough — pnpm installs and links a peer here, so this plugin's own lint, tests, and build resolve it without a second entry.

Do not mark such a peer `optional`. An optional peer is not auto-installed anywhere, including in the application that needs it, which is the failure this arrangement exists to prevent. `optional` means the consumer may legitimately not need the package at all.

So `hono` in `server/routes/` is a `dependency`, and `lucide-react` in `client/` is a peer. Shared runtime packages follow the peer rule below even in server code. A dynamic `import()` counts as a value import. A type-only import is erased from JavaScript but can survive in published declarations; if consumers must resolve it, declare the dependency or shared peer instead of relying on a devDependency.

### Prefer what the application already has

Before adding a client package, check the consuming application’s installed version. Reuse compatible versions so the application bundles one copy. Use `workspace:` only for packages included in the current workspace, and `catalog:` only when that workspace defines the corresponding entry.

### Runtime packages are peers, never dependencies

`@nocobase/app-server`, `@nocobase/app-client`, `@nocobase/db`, `@nocobase/i18n`, `@nocobase/service-provider`, `@nocobase/queue`, `@nocobase/caching`, `@nocobase/authorization`, `@nocobase/repository-input`, and every other `@nocobase/app-plugin-*` carry process-wide state or host-owned contracts — service tokens compared by object identity, React contexts, the application's queue service. A second copy splits that state, and nothing warns: the install succeeds, the build succeeds, and at runtime a demonstrably registered service reports `Service "..." is not registered`.

Declare each as a `peerDependency` — the published compatibility contract requiring a host-provided package. One declaration is enough; pnpm installs a peer and links it into this package's own `node_modules`, so lint, tests, and the build resolve it without a second entry to keep in step. `pnpm peers:check` enforces the packages in its recorded list; review newly identified shared packages explicitly. The generator already emits this shape for the capabilities you selected.

## Where tests go

Tests live in `tests/`, never beside the source they cover, grouped by the source directory they cover: `tests/client/` for pages, components and client services, `tests/server/` for services, routes and permission boundaries, `tests/database/` for migrations and seeds, `tests/cli/` for commands, and `tests/project/` for files at the package root and the build. Shared data and helpers go in `tests/fixtures/` and `tests/helpers/`, which hold no `*.test.ts`. `vitest.config.ts` picks the environment by directory: `tests/client/` runs under jsdom and everything else under Node, so a test needs no `// @vitest-environment` line. A plugin generated without client code has only the Node project; add the `client` project from `@nocobase/dev-config/vitest/react` together with its first client test, along with the jsdom test packages a plugin generated with client code declares.

## Testing with a database

A test takes its fixtures from `@nocobase/app-testing` alone, never from `@nocobase/db-testing` or `@nocobase/app-cli/testing` directly: `./server` carries everything a database test needs, `./cli` carries the command runner, and `./client` renders pages, described under "Testing a page" below. A test that needs a database takes it from there rather than configuring one: `createDatabaseTest()` gives each test migrated databases, and `describeMigration()` is the test every migration needs, applying, rolling back and reapplying it. Both run on SQLite by default and on the dialect `NOCOBASE_TEST_DB_DIALECT` names otherwise, so do not import a `@nocobase/db-<dialect>` package, configure `dialect: 'sqlite'` or `':memory:'`, or assert with SQL only one database understands, such as `PRAGMA` or `sqlite_master`; assert on the schema with `expectCollection()`. `pnpm db-tests:check` at the repository root enforces this, and `pnpm test:db <dialect> --filter <this-package>` runs the tests on another dialect. The `database` capability generates `tests/database/migrations.test.ts` in this shape.

## Testing through an application

Use `createAppTest()` from `@nocobase/app-testing/server` for real sign-in, permissions and plugin integration. Pass a fixture application's `createStandaloneServer` that registers this plugin and its required dependencies, or add the integration case to the target application's suite. One application serves the file by default; select `scope: 'test'` for independent application data. Sign in through `@nocobase/app-plugin-authentication/testing` and cover anonymous, authenticated-but-denied and authorized access. A command that opens the application uses `createTestAppConfig()` and `bindTestAppCommand()` from `@nocobase/app-testing/cli`, with isolated storage and configuration disposal in `finally`. The `nocobase-app-plugin-development` Skill's testing reference provides complete fixture and command examples.

## Testing a page

A page test renders the page with `renderWithApp()` from `@nocobase/app-testing/client` rather than mocking `@nocobase/app-client`. Pass this plugin in `plugins`, as `plugins: [plugin()]` with the factory `client/plugin.ts` exports, so its service providers run and its locales load; a plugin left out registers nothing, and the strict translations fail on the first key it would have supplied. `answerApi()` answers the requests the page sends; return a `Response` for errors and unexpected requests. `services` registers a stand-in for another plugin's client service; do not also register the plugin whose service it replaces. The helper owns the memory router, so render `Routes` and child `Route` elements inside it and pass the starting URL as `route`. Host route guards need a target-application test too. `useToaster()` is a test toaster whose messages `toasts()` lists. A plugin generated with client code has `@nocobase/app-testing` and the jsdom test packages in `devDependencies`, so put page tests in `tests/client/`, which `vitest.config.ts` runs under jsdom.

## Contributing CLI commands

A plugin can add commands to an application's `pnpm nocobase`, and can ask an application to run a command during its `pnpm build` or `pnpm dev`. Both are declared in `cli/index.ts` through `defineCliPlugin`, and the `cli` capability generates that entry with one example command.

A command extends `AppCommand` from `@nocobase/app-cli`: it returns its result, throws `CommandError` on failure, and gets `--json` for free. By default a command is static tooling that reads and writes files and packages. One that needs the application creates it with `this.withApp(async ({ app }) => …)`, which always shuts it down again, and calls `app.start()` only when it needs every provider running. Work users trigger while the application serves is a server route or a job, not a command. The `nocobase-app-plugin-development` Skill's CLI reference has the full contract.

Build and dev hooks are for a plugin that has to produce something before the application can run. Declaring the step here rather than in each application's build script is what keeps it correct: it appears only where this plugin is registered, and disappears with it.

```ts
buildHooks: {
  afterServerBuild: [{ label: 'Build artifacts', command: ['pnpm', 'nocobase', '<topic>', 'build'] }],
},
```

A hook command is any executable with its arguments, already split — no shell, so no quoting to get right, and no `&&` or pipes. The stage names say what exists when the hook runs: `beforeBuild` (empty `dist`), `afterClientBuild` (`dist/client`), `afterServerBuild` (`+ dist/server`), `afterBuild` (the installed deployment tree), and `beforeDev` for `pnpm dev`.

## HTTP routes

Every route under `/api` follows the HTTP API design in the `nocobase-app-development` Skill, `references/http-api.md` — in an application at `.agents/skills/nocobase-app-development/references/http-api.md`, in the NocoBase repository at `packages/app/app-skills/skills/nocobase-app-development/references/http-api.md`. Read it before adding a route. The rules a plugin breaks most often:

- Paths start with this plugin's namespace, its package name without `app-plugin-` in camelCase and in its singular or plural form, and every segment is camelCase: `/notificationInApp/messages/{messageId}/markRead`, `/users/{userId}/disable`. Register fixed segments before a `/:id` sibling.
- Data endpoints from `defineRepositoryApiRoutes` are `POST /api/{name}/{action}`; an exposure name is a camelCase segment.
- Standard methods for reading and writing; any other operation is `POST` to `/{collection}/{id}/{verb}`. `GET` never changes data.
- Success is `{ data }`, or `{ data, meta }` for a list.
- Failure is `throw new ApiError({ status, reason, domain, message })` from `@nocobase/app-server/router`, with this plugin's namespace as `domain`. Never write an error body by hand.
- Input is validated with zod through `apiValidator(target, schema)` from `@nocobase/app-server/router`, after the permission middleware; the handler reads only `context.req.valid(...)`.
- Every route declares itself for the application's API document with `describeRoute()` from `@nocobase/app-server/router`, after its authentication and permission middleware and before its validators: `tags` is this plugin's name in PascalCase, `summary` an English verb phrase, `operationId` the namespace, a verb and the resource in camelCase (`schedulerListOccurrences`). Responses use `dataResponse()`, `listResponse()`, `emptyResponse()` and `apiErrorResponse(status)` for each status the route can actually produce. Do not list `400` for input validation: a route that uses `apiValidator` gets the `400` automatically. List `400` yourself only for another reason, such as a failed precondition. `apiErrorResponses` is `401`, `403` and `500`, for an authenticated route with a permission check; otherwise list each status the route can return with `apiErrorResponse(code)`.
- Schemas live in `server/routes/schemas.ts`. A schema several routes share carries `.meta({ ref: '<PluginName><Thing>' })`, public fields carry `.meta({ description })`, and a response schema is annotated with the service's view type, `z.ZodType<OrderView>`, so it cannot drift from what the handler returns.
- A route reached without a credential declares `security: []`. Hide a route with `describeRoute({ hide: true })` and a one-line comment only when it serves the application's shell or build, is a browser-only flow such as an OAuth callback, is a documentation route, is a transport such as a WebSocket upgrade, or is a fallback router registered only while the plugin is unconfigured. Everything else, administrative routes included, is documented.
- Data endpoints are documented without a declaration; a field an exposure adds to every returned record goes in its `computedFields`. Routes on the authorization dispatcher are registered as `authz.routes.add(path, createRouteHandler(router))`, with `createRouteHandler` from `@nocobase/app-plugin-authorization/server/extension`; they are documented automatically and checked like any other route. A plugin with its own runtime dispatcher, a catch-all that hands each request to a router chosen at request time, registers each router with `addApiRouter({ owner, prefix, scope?, router })` on the service `apiDocsToken` resolves to, `scope` being the sub-path below `prefix` the dispatcher forwards to that router, and a target that is not a Hono router with `addUndeclaredApiRoute({ owner, method, path, reason })`, which is always reported as undeclared.
- Never declare `hono-openapi`; `pnpm peers:check` fails a plugin that does.
- Tests start the routes and expect `findUndeclaredApiRoutes()` and `findApiDocumentSchemaProblems()` from `@nocobase/app-server/router` to be empty. In the NocoBase repository, `pnpm openapi:check` starts each template on a SQLite test database and fails on an undeclared route, missing `tags`, `summary` or `operationId`, a duplicate `operationId` and schema problems, printing how to fix each one.

To learn what an application and its other plugins already serve, read the API document instead of their route sources. A running application serves Swagger UI at `<origin><APP_BASE_PATH>/api/swagger/docs` and the JSON at `<origin><APP_BASE_PATH>/api/swagger`, to a signed-in session or an API key created with `POST <APP_BASE_PATH>/api/apiKeys`:

```bash
curl -H "x-api-key: <key>" http://127.0.0.1:13000/main/api/swagger
```

`/main` is the application's `APP_BASE_PATH`. Without a valid credential the routes answer `401`; an application with no access check registered, such as one without the authentication plugin, answers `404`.

## Business permissions

Declare what a role may be granted in `shared/access.ts`, the one typed source the server registers from and the client reads: the pages, the settings items, and the business actions with how each action's records relate to a user. Register them with the authorization plugin from a provider's `boot`: settings items with `authz.settings.add`, and the businesses as a resource type of the plugin's own (`authz.resourceTypes.add({ type, items })`, the type being every business id's prefix, `crm` for `crm.deals`), each item with a title and a one-line description in the plugin's namespace. An action whose records relate to users is registered once per level, each its own action (`edit.related`, `edit.all`), so a grant names the level and the highest one held counts; an action without related records is registered as itself. Place every business and settings item in the permission workspace with `authz.ui.sections.add` and `authz.ui.place`. The application keeps the roles and resolves what a level reaches; the plugin keeps no list of another plugin's actions.

## Before you finish

```bash
pnpm --filter <this-package> lint
pnpm --filter <this-package> typecheck
pnpm --filter <this-package> test
pnpm --filter <this-package> build
```

Every server route owns and tests its own authentication and authorization boundary; mounting under `/api` authenticates nothing. Keep declarations, exports, dependencies, tests, README, and Plugin Skills aligned when capabilities change.

Read the host project’s root `AGENTS.md` for application development and verification. App-local plugins live in `packages/`; register the exported Client, Server and CLI entries in the host application after linking its workspace dependency.

## Migrations and seeds

A plugin's migrations and seeds live at `database/migrations` and `database/seeds`, declared in `server/plugin.ts`:

```ts
database: {
  migrations: './database/migrations',
  seeds: './database/seeds',
},
```

They are not laid out the way an application's are. An application puts them under `database/<connection>/`, one directory per configured connection. A plugin declares one set with no connection segment, because a plugin's tasks run against the installing application's default connection and only that one: it cannot know which additional connections an application defines, and cannot target one.

Two consequences follow, and both surface in someone else's application rather than here.

**A migration name must be unique across the whole application.** The runner flattens every source — the application's own directory and each registered plugin's — and rejects a duplicate name outright, which fails the run for everyone rather than only for the plugin that introduced it. Derive names from this package instead of using a bare timestamp.

**Ordering is by name across all sources.** Migrations from this plugin and from the application interleave in plain name order; they are not grouped by owner and this plugin's are not applied as a block. A migration here cannot assume anything an application's own migrations created, and the application's cannot assume this plugin's.

Execution history records this package name alongside each migration, so history stays attributable per plugin even though the run is shared.

Keep migrations self-contained and immutable once merged. Use `builder` for structure and `query` for data.

**A merged migration is never edited; the schema changes incrementally.** This plugin is published, and an installation records each migration as executed and never runs it again, so an edited migration leaves existing installations on the old schema while fresh ones get the new one. Leave a merged migration's file untouched, its formatting and comments included, and add a new migration that sorts after it and takes an installation from what the earlier migrations left behind to the target. Test that upgrade path with `describeMigration()`.

A seed is data the installing application needs in order to run. Sample or demonstration data is not: declare it as `defineSeed({ name, sample: true, run })` in the same `database/seeds`, or, when it has to go through other plugins' services, register it from a service provider's `boot()` on `sampleDataToken` from `@nocobase/app-server/sample-data` with a `name` prefixed by this package. Outstanding samples load when the application enables `app.sampleData`. Disabled samples leave seed history untouched. A plugin's configuration section maps its environment variables in `env` with a `description` and, where it applies, `secret`, `required`, `generate` or `firstStartOnly`, so `pnpm nocobase config variables` can tell a deployment what to supply.

## Server resource base and database builds

Every Server plugin declaration requires an absolute `baseDir`. In `server/plugin.ts`, calculate it with `path.resolve(import.meta.dirname, '..')` using `node:path`. Migrations, Seeds, and Jobs resolve only relative to this directory; the same declaration under `dist/server` resolves compiled resources. Keep source and published exports aligned.

After compiling database tasks and finishing JavaScript rewriting, run `nocobase-db-manifests` from `@nocobase/dev-config`. Publish the generated `.manifest.json` alongside the marked JavaScript in each migrations and seeds directory. Do not edit historical migration sources or bypass checksums to accommodate compilation differences.

The application must explicitly provide required shared server peers in its production dependencies because deployment disables automatic peer installation. Peer ranges must be compatible; the declaration alone does not guarantee one module across incompatible installed versions.

## Contract

Status: draft for review, incubated in NocoSupport. Change it here first, then in the code.

Links between business records and issues on issue trackers (GitHub, Linear, Jira, NocoBase Studio), and the snapshot of each linked issue kept current. This plugin owns what every tracker shares: the links and their snapshots, following an issue from a pasted link, opening a new one, reading links again on a schedule and on demand, ordering what arrives, and telling the business what changed. A platform plugin supplies the tracker's API and its webhook; a business supplies what a change means for its record. It depends on `@nocobase/app-plugin-connections`: every link belongs to a connection, and the schedule's reads are that connection's runs.

The tracker says what the issue is; the business keeps everything else about its record. Nothing is written to a tracker except a new issue someone chose to open. Comments are read, never written.

### Tables

- `issueLinks`: one business record following one issue. `id`, `platform`, `connectionId`, `key` (what identifies the issue on its platform for good, in lower case where the platform's names are not case sensitive), `label` (how people read it, such as `Owner/Repo#12` or `ENG-123`), `url`, `subjectType`, `subjectId` (the business record, such as a task), the snapshot (`title`, `body`, `closed`, `kind` `issue` or `pull`, `assignee`, `externalUpdatedAt`: the issue as last read), `syncStatus` (`synced`, `failed`), `syncError`, `syncedAt`, `createdAt`, `updatedAt`. Unique on `platform`, `connectionId`, `key` and `subjectType`: a subject may follow several issues, and one issue has at most one subject of each type. Indexed by `subjectType` and `subjectId`, and by `connectionId` and `syncedAt`.
- `issueComments`: the comments on a linked issue as last read. `id`, `linkId`, `externalId` (the comment's id on its platform), `author`, `body`, `url`, `externalCreatedAt`, `externalUpdatedAt`, `createdAt`, `updatedAt`. Unique on `linkId` and `externalId`; indexed by `linkId` and `externalCreatedAt`. A link's comments are removed with it.

### Server

- `IssueTracker<Ref>`: what a platform plugin registers with `issueTrackingToken.addTracker(tracker)` from its provider's `boot()`:
  - `platform` (the connection platform's id);
  - `parseRef(text)`: a pasted link or the platform's short form, or null; `keyOf(ref)`; `labelOf(url, key)`: how a stored link reads;
  - `read(connection, ref)`: the issue now, from an open connection;
  - `containers(connection)` and `container(connection, name)` → `{ fullName, hasIssues }`: where a new issue can go (a repository, a team, a project);
  - `assignees(connection, container)`: who a new issue there can be given to;
  - `create(connection, container, { title, body, assignee?, files? })` and `supportsFiles`;
  - `comments?(connection, ref, since)`: the comments changed at or after `since` (all when null), oldest first, at most a hundred. A platform without it has no comments read.
    An issue that is gone or out of the credentials' reach throws `IssueGoneError`, which is the link's trouble. Any other error is the connection's trouble.
- Webhooks go through the connections plugin: the platform's `webhook.verify` checks the delivery and `webhook.handle` calls `issueTrackingToken.received(connectionId, changes)` with each issue's new state, or that it was deleted.
- `issueTrackingToken`: the service:
  - `follow(subject, { platform, connectionId, text })`: reads the issue the text names and links the subject to it;
  - `open(subject, { platform, connectionId, container, title, body, assignee, files })`: opens a new issue and links the subject to it;
  - `unlink(linkId)`: removes the link and changes nothing on the platform;
  - `refresh(linkId, freshMs)`: reads a link again now, unless it was read within `freshMs`;
  - `links(subject)`: a subject's links;
  - `comments(linkId)`: a link's comments as last read, oldest first;
  - the schedule: per connection, the links read longest ago first, 20 a minute, each at most every five minutes, recorded as a run of kind `sync` of the connection, so skipping, backoff and the last error come from the connections plugin.
    What arrives is ordered by the issue's `externalUpdatedAt`: an answer older than the snapshot changes nothing.
- `IssueLinkHandler`: the business registers one per subject type:
  - `onChanged(transaction, link, issue, change)`, `change` saying `title?`, `body?` and `state?` (`closed` or `reopened`), inside the transaction that writes the snapshot;
  - `onLost?(transaction, link, code)`: the issue was gone or out of reach, called once when a link first fails;
  - `onComment?(transaction, link, comment)`: a comment written on the issue after the link was made, read for the first time, inside the transaction that keeps it; once per comment, an edit or a deletion not told. Comments written before the link are kept to be read, not told;
  - `frozen?(subjectIds)`: the subjects whose links are never read, such as a demonstration's.
- One layer serves several connections per platform; a business may use only one.

### As implemented (departures from the draft above)

- The snapshot is columns of `issueLinks` (`title`, `body`, `closed`, `kind`, `assignee`, `externalUpdatedAt`), not one JSON field, so the schedule can order and compare by them.
- `IssueTracker` also has `refOf(key)` (the reference a stored key is read again by: GitHub's key is its short form, the others' an issue id) and `validContainer(name)`. `keyOf(ref)` is best effort: where a pasted link names an identifier rather than the id a key keeps (Linear, Jira, Studio), only a read says the key. `read` and `create` take a third argument, `{ transaction }`, passed to the platform's business hooks (a demonstration's numbering reads through it).
- Following and opening are also offered in parts, so a business can call the platform before its transaction and write the link inside it: `read` then `link(transaction, subject, { platform, connectionId, issue })`, and `prepare({ platform, connectionId })` then its `create(input, transaction)`. The connection is read through the connections service, which uses the application's own database connection; on SQLite that waits for any transaction the caller holds, so `prepare` comes first. `create` and `open` remain as the two steps in one.
- `received(connectionId, changes)`: a change is `{ key, issue? }` or `{ key, deleted: true, code? }`, with `comments` written or edited and `deletedComments` (their platform ids) from the delivery. Without `issue`, the service reads the issue itself, and only when some live link follows it, so a platform whose delivery does not carry the whole issue (Linear, Jira) costs no read for issues nobody follows.
- `onChanged` is called for every answer no older than the snapshot, even one that changes nothing, so a business whose own write lost a race (an optimistic lock) catches up on the next read; `change` compares with the snapshot.
- A failed `read` that is not `IssueGoneError` ends the schedule's run for that connection as failed; links already read in the run keep what they read.
- Every read of a link by the schedule or `refresh` also reads its comments changed since the latest one kept, where the tracker has `comments`. Comments out of the credentials' reach (`IssueGoneError`) leave the issue as read; any other error is the connection's trouble. A kept comment is updated only by a newer `updatedAt`.
- The schedule records a `sync` run only when a connection has links due, so an idle connection gathers no runs.
- `unlink`, `get`, `links` and `linksOf` take an optional transaction; `containers` and `assignees` are kept for five minutes per connection and its last change.

### Not in this plugin

What a change means for the business record (its title, its status, who is told), which issue a business may follow, who may open one, the words of a new issue, and every platform's protocol, credentials and limits.
