# @nocobase/app-plugin-wechat

WeChat customer service over WeCom's API as a messaging platform: encrypted callbacks, message fetching by cursor, WeChat's reply limits, media and the connection settings form. It builds on `@nocobase/app-plugin-connections` (the `wechat` connection platform: sealed secret, callback token and key, Corp ID, test, webhook) and `@nocobase/app-plugin-messaging` (one `MessagingChannel` per WeCom connection).

## What it provides

- Server (`./server`): the `wechat` connection platform (capability `messaging`: switching it off stops receiving and sending) with its webhook, `WechatChannel`, `wechatToken` (`channel(connectionId)`, `client(connectionId)`, `inspect(...)`, `verifyAddress(...)`, `syncAll()`, `use(business)`, whose optional `gateway` hook gives a gateway of the business's own, such as one that never reaches WeCom), `WechatGateway`, the callback crypto and text helpers. No HTTP routes.
- Database: `wechatCursors`, the cursor of each account's messages per connection.
- Configuration (`./server/config`): `defineWechatConfig()`, registered by the App as its `wechat` section: `apiBase` (tests) and `schedule` (the ten-minute fetch, on by default).
- Client (`./client`): the WeCom form on System settings › Integrations › Connections, with the setup steps.
- Locales in the ten supported languages, and the Skill `skills/nocobase-app-plugin-wechat`.

See the Contract and "As implemented" sections of `AGENTS.md` for the design.

## Verification

```bash
pnpm --filter @nocobase/app-plugin-wechat lint
pnpm --filter @nocobase/app-plugin-wechat typecheck
pnpm --filter @nocobase/app-plugin-wechat test
pnpm --filter @nocobase/app-plugin-wechat build
```
