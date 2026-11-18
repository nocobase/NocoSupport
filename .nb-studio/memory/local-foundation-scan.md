---
name: Disable Foundation scanning before the first local UI startup
description: A queued Foundation source scan resumes even with scanOnStart false and can block local browser requests; use a fresh isolated test database.
type: feedback
modified: 2026-11-17
---

For local browser verification, set `FOUNDATION_SCAN_ON_START=false` before the first startup of the isolated test database. The default first scan can occupy the main server thread long enough for page navigation to time out; a ready banner alone does not establish that pages respond.

**Why:** Turning scanning off after a generation has been queued does not cancel it. Foundation resumes the durable queued generation on startup, even with `scanOnStart: false`. This was reproduced with `@nocobase/app-plugin-foundation` 0.1.0-beta.20; a CPU sample pointed to `server/static-values.js` in that package.

**How to apply:** If a disposable local database already queued a scan, stop the dev server and select a fresh isolated SQLite database using `pnpm nocobase config set database.connections.main.database=<test-name>.sqlite`, then start with the setting above. Preserve the old database. Never use a production or management database for this workaround. This repository's server tests already suppress Foundation startup scanning in `tests/setup/foundation-scan.ts`.
