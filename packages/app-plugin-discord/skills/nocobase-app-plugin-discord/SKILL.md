---
name: nocobase-app-plugin-discord
description: Use when an App connects a Discord bot through @nocobase/app-plugin-discord - registering the plugin and its `discord` configuration section, creating or editing a Discord connection (bot token, staff role IDs) on System settings › Integrations › Connections or from business code through connectionsToken, making Discord messages mean something to the business through a messaging handler, naming the thread a reply opens, supplying reply files, a refused-files notice, an inbound file policy or a demo gateway through discordToken.use(), reading Discord over REST with discordToken.client(connectionId), or working out why a Discord connection does not connect, receive or send. Not for what a message means to the business (the messaging handler) or for other chat platforms.
---

# Discord

`@nocobase/app-plugin-discord` is Discord as a platform. It registers the `discord` connection platform with `@nocobase/app-plugin-connections` and one `MessagingChannel` per Discord connection with `@nocobase/app-plugin-messaging`. It holds the Gateway connection, reads and sends messages, opens threads and carries files; the business decides what a message means.

## Use this Skill when

- Connecting a Discord bot to an App, or letting administrators manage one on the Connections page.
- Opening or continuing a business record from a Discord mention or thread.
- Giving Discord what only the business knows: a thread's name, a reply's files, what to say when files were refused, which received files may be kept, a demo gateway.
- Reading Discord channels and messages from server code without the Gateway.

Not for the business meaning of a message (register a `MessagingHandler`, see the `nocobase-app-plugin-messaging` Skill) or for credentials of other platforms.

## Prerequisites

- `@nocobase/app-plugin-connections` and `@nocobase/app-plugin-messaging` registered before it: `pnpm nocobase plugin register @nocobase/app-plugin-discord` adds it to `client/plugins.ts` and `server/plugins.ts`.
- `SECRETS_KEYS` configured, or the bot token cannot be saved (`SECRETS_NOT_CONFIGURED`).
- The configuration section, in the App's `server/config/`: `export default defineDiscordConfig()` from `@nocobase/app-plugin-discord/server/config`, registered as `discord` in `defaultAppConfigs()`. `discord.gateway` (`DISCORD_GATEWAY`, default on) opens the Gateway connection in this process; turn it off in a process that should not receive events. `discord.apiUrl` points at another API address, for tests.
- In the Discord developer portal: an application with a bot, its token, and the Message Content intent on. Without the intent the connection's test fails with `DISCORD_INTENT_MISSING`.

## Public surfaces

Server, from `@nocobase/app-plugin-discord/server`:

- Connection platform `discord`: secret field `botToken`; settings `{ staffRoleIds: string[] }` (17 to 20 digit role IDs, at most 50; members holding one count as the organization's own people, `fromOwnTenant`). `test` reads the bot and stores `{ userId, name, applicationId, readsMessages, servers }` (`servers`: the first 200 servers the bot is in, `{ id, name, icon }`, the icon a hash for Discord's CDN, left out when Discord would not list them) as the connection's identity. `start` opens the Gateway connection for an enabled connection with a token; `stop` closes it. A connection without a token opens nothing.
- `discordToken` (`DiscordService`): `channel(connectionId)` the connection's `DiscordChannel`, added to the messaging service the first time it is asked for (the plugin also adds one for every Discord connection at start); `channels()`; `client(connectionId)` the REST client (`DiscordGateway`) of a saved connection; `inspect(botToken, { name })` checks a token before saving it and answers the bot (throws `DiscordApiError`, `code` `UNREACHABLE` or Discord's own code); `gatewayFor(input)`; `use(business)`.
- `DiscordBusiness` hooks for `use()`, all optional: `gateway({ connectionId, botToken, name })` a gateway to use instead of Discord's own (answer `undefined` for the real one; subclass `DiscordGateway`); `outboundFiles(payload)` the files of an outbound message, up to ten per Discord message; `filesNotSent({ connectionId, text, count })` the words posted when files were refused or missing; `inboundFiles(refs, download)` the policy for received files (default: each file up to 25 MB); `chatLocale(connectionId)` the locale stored on a new chat (default `en-US`).
- `DiscordChannel` (a `MessagingChannel`, platform `discord`, `connectionId` the connection's id): `connect()`, `disconnect()`, `receive(event)` (what the Gateway hands over; only mentions of the bot and messages in bound threads are stored), `lifecycle(event)` (channel and server updates rename chats, deletions remove them), `connectionStatus`, and everything `MessagingChannel` offers.
- `DiscordGateway`, `DiscordApiError`, `inviteUrl(applicationId)`, `discordWords`, `splitMessage`, `discordSettingsSchema`.

Client, from `@nocobase/app-plugin-discord/client`: the default plugin factory registers `DiscordConnectionForm` in `connectionFormsToken` (token write-only, staff role IDs, setup steps, the invite link once the connection has been tested), registers no Runs tab (`runs: false`: messages are pushed over the Gateway and nothing is scheduled), and tells `messagingPlatformsToken` that Discord calls a thread a Thread, so messaging's Chats tab uses Discord's word. Register `messaging()` in `client/plugins.ts` alongside it. `inviteUrl` is exported too.

No HTTP routes: connections are managed through `@nocobase/app-plugin-connections`' API.

## App workflow

1. Register the plugin and the `discord` configuration section.
2. Create the connection on System settings › Integrations › Connections, or in server code with `connectionsToken.create({ platform: 'discord', name, enabled: true, settings: { staffRoleIds }, secrets: { botToken } })`, then `connectionsToken.test(id)` so its identity (the bot's id, which mentions are matched against) is known.
3. Register a `MessagingHandler` with `messagingToken.handle()` for what a message means.
4. Queue replies with `messagingToken.send(connection, { platform: 'discord', connectionId, chatId, targetMessageId, kind, text, payload })`. `targetMessageId` is the thread's id (a reply into the thread) or `channelId:messageId` (an answer to one message). Put the thread's name in `payload.threadName`: the first message into a thread that does not exist yet opens it on the root message under that name (`Support` without one). Files are read by the `outboundFiles` hook from the same payload.
5. Call `discordToken.use({...})` from a provider's `boot()` for the hooks the business needs.

## Ownership

The plugin owns the platform registration, the Gateway, the channel, the configuration factory and the form. The App owns its handler, its hooks, which connection a business uses, demo connections and demo data, and any page of its own over a connection (it reads and writes the connection through `connectionsToken`).

## Failure modes

- A connection's `connectionStatus` is `error` with the Gateway's message (`disallowed intents` when the Message Content intent is off), or `SECRET_UNAVAILABLE` when its token cannot be opened.
- Discord error codes that retrying cannot change (unknown channel or message, missing access or permissions, invalid form body, thread archived or locked) fail an outbound message at once; others retry with the messaging backoff and are recorded as `UNREACHABLE` or Discord's code.
- Several processes each open a Gateway connection and receive every event; a message is stored once by its id. Set `discord.gateway: false` where events should not be received.

## Verification

- `GET /api/connections/platforms` lists `discord`; `POST /api/connections/{id}/test` answers `succeeded` and the connection's identity names the bot.
- Mentioning the bot in a channel stores one `messagingInbound` row with the connection's id; chatter without a mention stores nothing.
- A reply queued with `payload.threadName` opens a thread with that name and posts into it with no mentions.
