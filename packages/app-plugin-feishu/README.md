# @nocobase/app-plugin-feishu

Feishu (and Lark) as a messaging and notification platform: long connection, topics, rich text, files, the `feishu` notification channel type and the connection settings form. It builds on `@nocobase/app-plugin-connections` (the `feishu` connection platform: sealed app secret, App ID and edition, test, long connection start and stop) and `@nocobase/app-plugin-messaging` (one `MessagingChannel` per Feishu connection).

## What it provides

- Server (`./server`): the `feishu` connection platform (capability `messaging`: switching it off stops receiving and sending; capability `notifications`: the bot may post notification cards), `FeishuChannel`, `FeishuNotificationChannel` (the `feishu` notification channel type: an interactive card in a group), `feishuToken` (`channel(connectionId)`, `postableGroups(connectionId)`, `client(connectionId)`, `inspect(credentials)`, `use(business)` for the business's hooks: demo gateway, reply files, refused-files notice, received-file policy, file markers, notes, chat locale, closed-topic code), `FeishuGateway` and the content helpers. No HTTP routes.
- Configuration (`./server/config`): `defineFeishuConfig()`, registered by the App as its `feishu` section: `longConnection` (`FEISHU_LONG_CONNECTION`, on by default) and `baseUrl` (tests).
- Client (`./client`): the Feishu form on System settings › Integrations › Connections, with the setup steps for the developer console.
- Locales in the ten supported languages, and the Skill `skills/nocobase-app-plugin-feishu`.

See the Contract and "As implemented" sections of `AGENTS.md` for the design.

## Verification

```bash
pnpm --filter @nocobase/app-plugin-feishu lint
pnpm --filter @nocobase/app-plugin-feishu typecheck
pnpm --filter @nocobase/app-plugin-feishu test
pnpm --filter @nocobase/app-plugin-feishu build
```
