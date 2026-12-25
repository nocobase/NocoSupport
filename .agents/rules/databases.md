# Databases: SQLite, PostgreSQL and MySQL

NocoSupport is developed and demonstrated on SQLite, and installations may run it on PostgreSQL or MySQL. SQLite forgives what the other two refuse, so a query that passes every test on SQLite can still fail on a server. Run the tests on a server after changing a migration, a query or a search:

```bash
NOCOBASE_TEST_DB_DIALECT=postgres POSTGRES_HOST=127.0.0.1 POSTGRES_PORT=5432 POSTGRES_USER=<user> POSTGRES_PASSWORD=<password> POSTGRES_DATABASE=postgres pnpm exec vitest run --project node <files>
NOCOBASE_TEST_DB_DIALECT=mysql MYSQL_HOST=127.0.0.1 MYSQL_PORT=3306 MYSQL_ADMIN_USER=root MYSQL_ADMIN_PASSWORD=<password> pnpm exec vitest run --project node <files>
```

`@nocobase/app-testing` creates and drops an isolated database for each application a test starts. `@nocobase/db-sqlite` and `@nocobase/db-postgres` are `dependencies` (PostgreSQL since 2026-12-15, for the Docker image, whose installer runs PostgreSQL: see [build-and-deploy.md](build-and-deploy.md)) and the other drivers development dependencies, so a build carries SQLite and PostgreSQL. With two drivers in `dependencies`, `pnpm nocobase config init` refuses without `--dialect` when there is no terminal, so everything that runs it unattended names the dialect (the READMEs use `--dialect sqlite`, the installer `--dialect postgres`). A deployment on MySQL promotes its driver to `dependencies` (see `docs/development.md`, Review your configuration).

What the first run on both found (2026-12-10), and what to keep doing:

- **A constraint is dropped as a constraint.** `unique()` creates a constraint, and PostgreSQL refuses to drop it with `dropIndex`. Use `dropConstraint` for a name `unique()` created; on SQLite and MySQL it drops the index. An `index()` stays `dropIndex`.
- **Drop an index before its column, in its own change.** In one `alterCollection` PostgreSQL drops the column first, taking the index with it, and the index's drop then fails.
- **LIKE matches case on PostgreSQL.** A user-facing search lower-cases both sides: `eb(eb.fn.lower('name'), 'like', `%${q.toLowerCase()}%`)`. A Repository filter's `includes(..., { mode: 'insensitive' })` already does. LIKE on a key prefix that is always written the same way may stay as it is.
- **No LIKE on a JSON column.** PostgreSQL refuses it, and writes JSON with spaces SQLite does not. Filter on a plain column (an entry's `action`), then read the JSON in code.
- **A file's id is a UUID column on PostgreSQL**, which answers other text with an error rather than no row. An id from a request is checked with `isFileId()` (`server/support/files.ts`) before it is queried.
- **Column lengths are enforced.** SQLite stores any length; PostgreSQL and MySQL refuse a value longer than its column. Test fixtures use real UUIDs for 36-character ids, and stubbed services answer values as long as real ones.
- **No order without `orderBy`.** PostgreSQL returns an updated row last, and its collation sorts `ou_9` before `U1` where SQLite's sorts it after. A query or test helper whose order matters states it.
- **No LIMIT inside `in (…)`.** MySQL refuses `id in (select … limit n)`, and the query layer has no derived tables. For each group's latest `n`, keep the rows for which no `n`-th newer row exists: `not exists (select … where newer is later … order by … limit 1 offset n - 1)` (`server/support/ai-state.ts`, `server/routes/support/eval-runs.ts`).
- **An aggregate's time is not decoded.** The query layer turns a selected time column into an instant, but not a `max()` or `min()` of one, and MySQL's driver reads the UTC time stored there as local time. Read such a value with `aggregateInstant(connection, value)` (`server/support/ticket-rows.ts`), and pass it, not the raw value, to a later comparison.
- **Run the whole suite one database at a time.** On a server each test file starts its application slower than on SQLite, and `vitest.config.ts` gives the node tests five minutes there instead of thirty seconds. A test with a time limit of its own, or one that counts statements on a connection background jobs share, can still fail under the full run; run its file alone before changing anything.

## What a test application starts on

On SQLite the first application a Vitest run starts migrates a template database, and every later one starts on a copy of that file (`tests/setup/migrated-database.ts`): running the whole migration history for each was more than half of the time of a file with one test. Keep these true when changing it; `tests/project/migrated-database.test.ts` checks them:

- **The migrator still runs on the copy.** It loads every source, checks every recorded checksum and applies what is missing. Seeds are never in the template, because they read the configuration each test sets.
- **Tests of migrations migrate.** Only `latest()` on a disposable database file that does not exist yet gets a copy. `describeMigration()` and `createTestDatabase()` open theirs first, so they are never served.
- **The key covers what the result depends on**: the migration files' contents and options, the lockfile and package versions, the connection's options and Node.js. A local migration that imports a relative module, or one that reads the configuration or a service, makes every application migrate for itself. That is correct but slow, so keep migrations self-contained.
- **A template belongs to one run.** It lies under `.application-templates/` in the test database directory, named by the Vitest process, and the next run removes those whose process has ended.
- **PostgreSQL and MySQL are not served.** Each application migrates its own database there.

`tests/setup/password-hashes.ts` answers a repeated scrypt input from memory within a test file, on every database, so signing in to an existing account costs nothing. Creating an account through `POST /users` still computes two hashes, so a file whose every test creates its own people pays for them: create them once where the tests do not change them.

## Dropping fields on SQLite

When an upgrade drops a field on a table other tables reference, use `transaction: false` and make the steps safe to retry. Knex rebuilds the table and cannot suspend foreign key checks inside a transaction. Test with a referencing row.

The already shipped `202611070070_merge_support_mailbox_ack` must keep its checksum. The pinned Knex patch uses SQLite's native column removal for the mailbox acknowledgment fields in both directions. When updating Knex, keep the populated mailbox migration test passing before removing the patch.
