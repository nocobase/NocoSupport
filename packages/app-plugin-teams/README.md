# @nocobase/app-plugin-teams

Microsoft Teams as a messaging platform: the Bot Framework webhook, channel threads, inline images, channel documents through Graph, the Teams app package and the connection settings form. It builds on `@nocobase/app-plugin-connections` (the `teams` connection platform: App ID, tenant, sealed client secret, test, webhook verification and handling) and `@nocobase/app-plugin-messaging` (one `MessagingChannel` per Teams connection).

## What it provides

- Server (`./server`): the `teams` connection platform (capability `messaging`: switching it off stops receiving and sending), `TeamsChannel`, `teamsToken` (`channel(connectionId)`, `inspect(credentials)`, `verify(connectionId, request)`, `fileConsent(connectionId)`, `appPackage(input)`, `use(business)` for the business's hooks: reply files, refused-files notice, received-file policy, chat locale, activity notice, and `gateway` / `graph` for a Bot Framework and Graph client of the business's own, such as one that never reaches Microsoft), `TeamsGateway`, `TeamsGraph` and helpers. A migration for its `teamsChannels` table. No HTTP routes: Microsoft delivers to `POST /api/connections/{id}/webhook`.
- Configuration (`./server/config`): `defineTeamsConfig()`, registered by the App as its `teams` section: `loginUrl`, `keysUrl`, `graphUrl` (tests).
- Client (`./client`): the Teams form on System settings › Integrations › Connections, with the Azure setup steps.
- Locales in the ten supported languages, and the Skill `skills/nocobase-app-plugin-teams`.

See the Contract and "As implemented" sections of `AGENTS.md` for the design.

## Verification

```bash
pnpm --filter @nocobase/app-plugin-teams lint
pnpm --filter @nocobase/app-plugin-teams typecheck
pnpm --filter @nocobase/app-plugin-teams test
pnpm --filter @nocobase/app-plugin-teams build
```
