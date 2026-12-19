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

## Dropping fields on SQLite

When an upgrade drops a field on a table other tables reference, use `transaction: false` and make the steps safe to retry. Knex rebuilds the table and cannot suspend foreign key checks inside a transaction. Test with a referencing row.

The already shipped `202611070070_merge_support_mailbox_ack` must keep its checksum. The pinned Knex patch uses SQLite's native column removal for the mailbox acknowledgment fields in both directions. When updating Knex, keep the populated mailbox migration test passing before removing the patch.
