# @nocobase/app-plugin-discord

Discord as a messaging and notification platform: Gateway connection, threads, attachments, notifications and the connection settings forms. It builds on `@nocobase/app-plugin-connections` (the `discord` bot platform: sealed bot token, staff role IDs, test, Gateway start and stop; the `discord-webhook` channel webhook platform), `@nocobase/app-plugin-messaging` (one `MessagingChannel` per Discord connection) and `@nocobase/app-plugin-notification` (the `discord` channel type).

## What it provides

- Server (`./server`): the `discord` connection platform (capabilities `messaging`, on for a new connection: switching it off stops receiving and sending; `notifications`, on for a new connection: posting notifications into the bot's channels), the `discord-webhook` connection platform (one channel's webhook, notifications only), the `discord` notification channel type (`DiscordNotificationChannel`), `DiscordChannel`, `discordToken` (`channel(connectionId)`, `client(connectionId)`, `postableChannels(connectionId)`, `inspect(botToken)`, `use(business)` for the business's hooks: demo gateway, reply files, refused-files notice, received-file policy, chat locale), `DiscordGateway` and helpers. One HTTP route: `GET /api/discord/connections/{connectionId}/channels`, the channels a bot connection can post in.
- Notifications: the App configures one channel, `notification.channels.discord: { type: discord }`; each message names its connection (`{ connectionId, channelId?, title, content?, url?, label?, color? }`, `channelId` for a bot connection only). Where a notification goes is the business's choice, not the connection's.
- Configuration (`./server/config`): `defineDiscordConfig()`, registered by the App as its `discord` section: `gateway` (`DISCORD_GATEWAY`, on by default) and `apiUrl` (tests).
- Client (`./client`): the Discord bot and Discord Webhook forms on the Connections page, with setup steps that follow the switched-on capabilities; Discord's word for a thread on messaging's Chats card.
- Locales in the twelve supported languages, and the Skill `skills/nocobase-app-plugin-discord`.

See the Contract and "As implemented" sections of `AGENTS.md` for the design.

## Adding UI components

Run shadcn from this plugin's directory. `components.json`, the generation stylesheet and tooling are included for every plugin with client code.

```bash
pnpm exec shadcn add @nocobase/permission-editor --dry-run
pnpm exec shadcn add @nocobase/permission-editor
```

Keep the generated `#components/*` imports: `package.json#imports` resolves development sources, and `publishConfig.imports` binds every published condition to `dist/client`. Review added client value dependencies and declare them as peers, keep exported types explicit for declarations, and run this plugin's checks before rendering it in the consuming application.

## Verification

```bash
pnpm --filter @nocobase/app-plugin-discord lint
pnpm --filter @nocobase/app-plugin-discord typecheck
pnpm --filter @nocobase/app-plugin-discord test
pnpm --filter @nocobase/app-plugin-discord build
```
