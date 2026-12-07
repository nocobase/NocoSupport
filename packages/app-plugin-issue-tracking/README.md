# @nocobase/app-plugin-issue-tracking

Links between business records and issues on issue trackers, with the snapshot of each linked issue kept current: following an issue from a pasted link, opening a new one, reading links again on a schedule (as runs of their connection) and on demand, ordering what webhooks bring, and telling the business what changed. Platform plugins (`@nocobase/app-plugin-github`, `-linear`, `-jira`, `-nocobase-studio`) register the trackers; the business registers a handler per record type.

## What it provides

- Server (`./server`): `issueTrackingToken` (`addTracker`, `handle`, `read`, `link`, `follow`, `create`, `open`, `unlink`, `refresh`, `get`, `links`, `linksOf`, `comments`, `containers`, `assignees`, `received`, `sync`, `syncAll`), the `IssueTracker` and `IssueLinkHandler` interfaces, `IssueGoneError`, `IssueTrackerError`, `IssueTrackingError`. Migrations for `issueLinks` and `issueComments` (each linked issue's comments, read, never written); a job that reads due links every minute. No HTTP routes and no client.
- The Skill `skills/nocobase-app-plugin-issue-tracking`.

See the Contract section of `AGENTS.md` for the design.

## Verification

```bash
pnpm --filter @nocobase/app-plugin-issue-tracking lint
pnpm --filter @nocobase/app-plugin-issue-tracking typecheck
pnpm --filter @nocobase/app-plugin-issue-tracking test
pnpm --filter @nocobase/app-plugin-issue-tracking build
```
