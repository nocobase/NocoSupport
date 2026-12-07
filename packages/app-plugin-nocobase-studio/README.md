# @nocobase/app-plugin-nocobase-studio

NocoBase Studio as an issue tracker: the `studio` connection platform (server address, API key, default owner, test, and an `issues` capability: while it is off, no new issue is opened) and the `studio` issue tracker of `@nocobase/app-plugin-issue-tracking` (issues by link or identifier, projects, people, new issues with owners and attachments). Studio sends no webhooks, so links are read on the issue-tracking schedule and on demand.

## What it provides

- Server (`./server`): the connection platform and tracker, `studioToken` (`inspect(credential)`, `members(connectionId)`, `membersFor(credential)`, `gatewayFor`, `use(business)`), `StudioClient`, `StudioGateway`, `StudioApiError` and the link helpers. No HTTP routes, no tables and no configuration section.
- Client (`./client`): the NocoBase Studio form on System settings › Integrations › Connections.
- The Skill `skills/nocobase-app-plugin-nocobase-studio`.

See the Contract section of `AGENTS.md` for the design.

## Verification

```bash
pnpm --filter @nocobase/app-plugin-nocobase-studio lint
pnpm --filter @nocobase/app-plugin-nocobase-studio typecheck
pnpm --filter @nocobase/app-plugin-nocobase-studio test
pnpm --filter @nocobase/app-plugin-nocobase-studio build
```
