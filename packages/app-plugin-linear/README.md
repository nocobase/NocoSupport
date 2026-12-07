# @nocobase/app-plugin-linear

Linear as an issue tracker: the `linear` connection platform (API key, webhook signing secret, test, signed webhook, and an `issues` capability: while it is off, no new issue is opened and no delivery is kept) and the `linear` issue tracker of `@nocobase/app-plugin-issue-tracking` (issues by link or `ENG-123`, teams, members, new issues with files in Linear's storage).

## What it provides

- Server (`./server`): the connection platform and tracker, `linearToken` (`inspect(token)`, `gatewayFor`, `use(business)`), `LinearClient`, `LinearGateway`, `LinearApiError` and the link helpers. No HTTP routes and no tables: deliveries go to `POST /api/connections/{id}/webhook`.
- Configuration (`./server/config`): `defineLinearConfig()`, registered by the App as its `linear` section: `apiUrl`, `webUrl` (tests).
- Client (`./client`): the Linear form on System settings › Integrations › Connections.
- The Skill `skills/nocobase-app-plugin-linear`.

See the Contract section of `AGENTS.md` for the design.

## Verification

```bash
pnpm --filter @nocobase/app-plugin-linear lint
pnpm --filter @nocobase/app-plugin-linear typecheck
pnpm --filter @nocobase/app-plugin-linear test
pnpm --filter @nocobase/app-plugin-linear build
```
