# @nocobase/app-plugin-slack

Slack as a messaging and notification platform: Socket Mode connection, threads, files, the `slack` notification channel type and the connection settings form. It builds on `@nocobase/app-plugin-connections` (the `slack` connection platform: sealed bot and app-level tokens, test, Socket Mode start and stop) and `@nocobase/app-plugin-messaging` (one `MessagingChannel` per Slack connection).

## What it provides

- Server (`./server`): the `slack` connection platform (capability `messaging`: switching it off stops receiving and sending; capability `notifications`: the bot may post notifications), `SlackChannel`, `SlackNotificationChannel` (the `slack` notification channel type: a message with a colored bar and a link button in a channel), `slackToken` (`channel(connectionId)`, `postableChannels(connectionId)`, `client(connectionId)`, `inspect(tokens)`, `use(business)` for the business's hooks: demo gateway, reply words and files, refused-files notice, received-file policy, chat locale), `SlackGateway` and helpers. No HTTP routes.
- Configuration (`./server/config`): `defineSlackConfig()`, registered by the App as its `slack` section: `socketMode` (`SLACK_SOCKET_MODE`, on by default) and `apiUrl` (tests).
- Client (`./client`): the Slack form on System settings › Integrations › Connections, with the app manifest and setup steps.
- Locales in the ten supported languages, and the Skill `skills/nocobase-app-plugin-slack`.

See the Contract and "As implemented" sections of `AGENTS.md` for the design.

## Verification

```bash
pnpm --filter @nocobase/app-plugin-slack lint
pnpm --filter @nocobase/app-plugin-slack typecheck
pnpm --filter @nocobase/app-plugin-slack test
pnpm --filter @nocobase/app-plugin-slack build
```
