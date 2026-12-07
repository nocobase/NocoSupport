---
name: nocobase-app-plugin-discord
description: Use when an App connects a Discord bot through @nocobase/app-plugin-discord - registering the plugin and its `discord` configuration section, creating or editing a Discord connection (bot token, staff role IDs) on System settings › Integrations › Connections or from business code through connectionsToken, making Discord messages mean something to the business through a messaging handler, naming the thread a reply opens, supplying reply files, a refused-files notice, an inbound file policy or a demo gateway through discordToken.use(), reading Discord over REST with discordToken.client(connectionId), sending notifications to Discord through a bot connection (capability `notifications`) or a channel webhook connection (platform `discord-webhook`) with the `discord` notification channel type, listing where a bot can post (discordToken.postableChannels, GET /api/discord/connections/{connectionId}/channels), or working out why a Discord connection does not connect, receive or send. Not for what a message means to the business (the messaging handler) or for other chat platforms.
---

# Discord

`@nocobase/app-plugin-discord` is Discord as a platform. It registers the `discord` connection platform with `@nocobase/app-plugin-connections` and one `MessagingChannel` per Discord connection with `@nocobase/app-plugin-messaging`. It holds the Gateway connection, reads and sends messages, opens threads and carries files; the business decides what a message means.

## Use this Skill when

- Connecting a Discord bot to an App, or letting administrators manage one on the Connections page.
- Opening or continuing a business record from a Discord mention or thread.
- Giving Discord what only the business knows: a thread's name, a reply's files, what to say when files were refused, which received files may be kept, a demo gateway.
- Reading Discord channels and messages from server code without the Gateway.
- Posting notifications to Discord channels, through a bot or a channel webhook.

Not for the business meaning of a message (register a `MessagingHandler`, see the `nocobase-app-plugin-messaging` Skill) or for credentials of other platforms.

## Prerequisites

- `@nocobase/app-plugin-connections` and `@nocobase/app-plugin-messaging` registered before it: `pnpm nocobase plugin register @nocobase/app-plugin-discord` adds it to `client/plugins.ts` and `server/plugins.ts`.
- `SECRETS_KEYS` configured, or the bot token cannot be saved (`SECRETS_NOT_CONFIGURED`).
- The configuration section, in the App's `server/config/`: `export default defineDiscordConfig()` from `@nocobase/app-plugin-discord/server/config`, registered as `discord` in `defaultAppConfigs()`. `discord.gateway` (`DISCORD_GATEWAY`, default on) opens the Gateway connection in this process; turn it off in a process that should not receive events. `discord.apiUrl` points at another API address, for tests.
- In the Discord developer portal: an application with a bot, its token, and, for chat, the Message Content intent on. With `messaging` on and the intent off the connection's test fails with `DISCORD_INTENT_MISSING`.
- For notifications, `@nocobase/app-plugin-notification` registered before it (without it the channel type is not registered) and one channel configured in the App's `notification` defaults: `channels: { discord: { type: 'discord' } }`.

## Public surfaces

Server, from `@nocobase/app-plugin-discord/server`:

- Connection platform `discord`: secret field `botToken`; settings `{ staffRoleIds: string[] }` (17 to 20 digit role IDs, at most 50; members holding one count as the organization's own people, `fromOwnTenant`). `test` reads the bot and stores `{ userId, name, applicationId, readsMessages, servers }` (`servers`: the first 200 servers the bot is in, `{ id, name, icon }`, the icon a hash for Discord's CDN, left out when Discord would not list them) as the connection's identity. `start` opens the Gateway connection for an enabled connection with a token; `stop` closes it. A connection without a token opens nothing. Capability `messaging` (on by default): switched off, `start` opens nothing, messaging drops what arrives and fails what is owed (`MESSAGING_OFF`). Capability `notifications` (on by default; nothing posts until a business names the connection as a target): lets the `discord` channel type post through the bot; on alone, no Gateway is opened and no intent is needed.
- Connection platform `discord-webhook`: secret field `webhookUrl` (`https://discord.com/api/webhooks/{id}/{token}`; `discordapp.com`, the `ptb.` and `canary.` hosts and an API version are accepted, or an address under `discord.apiUrl` for tests; a query, credentials or any other host is refused), no settings, no capabilities. `test` reads the webhook with its own address and keeps `{ name, channelId, guildId }` and `channelName` and `guildName`, read through an enabled `discord` bot connection in the same server (null when none can read the channel; the test does not fail over it). The card shows `Captain Hook · #general`; it fails with `WEBHOOK_URL_MISSING`, `WEBHOOK_URL_INVALID`, `WEBHOOK_NOT_FOUND` or `UNREACHABLE`, never naming the address.
- Notification channel type `discord` (`DiscordNotificationChannel`, registered from the provider's `boot()` when the notification plugin is present). Message `{ connectionId, channelId?, title, content?, url?, label?, color? }`: `channelId` (17 to 20 digits) is required for a bot connection and refused for a webhook connection; `url` is http(s); no `to`, one recipient. It posts one embed (title cut to 256 characters, `content` as its description cut to 4096, `url`, `label` as the author line above the title, `color` an RGB integer for its side) with `allowed_mentions: { parse: [] }`: a bot to `POST /channels/{channelId}/messages` with a nonce from the delivery id, a webhook to its address with `?wait=true`. 2xx is accepted (Discord's message id kept); 429 retries on the same channel after Discord's Retry-After; 401, 403, 404 and other 4xx fail for good; 5xx and a lost answer are `submission_unknown`. A missing, disabled or non-Discord connection, a bot with `notifications` off or no token, and a wrong `channelId` fail for good without asking Discord. Errors carry Discord's status and code, never a token or a webhook address. No `compose()`/`resolveUsers()`: it takes no part in `notify()` and offers no test send; send it with `notificationService.send({ messages: { discord: {...} } })`.
- `GET /api/discord/connections/{connectionId}/channels` (`discordListPostableChannels`, requires the `connections` settings item `read`): `{ data: [{ serverId, serverName, channels: [{ id, name }] }], meta: { total } }`, the text and announcement channels where the bot may view, send messages and embed links, worked out from roles and overwrites. `404` `CONNECTION_NOT_FOUND` (not a bot connection), `400` `NOTIFICATIONS_OFF` or `BOT_TOKEN_MISSING`, `503` `DISCORD_UNAVAILABLE`. `discordToken.postableChannels(connectionId)` answers the same in server code.
- `discordToken` (`DiscordService`): `channel(connectionId)` the connection's `DiscordChannel`, added to the messaging service the first time it is asked for (the plugin also adds one for every Discord connection at start); `channels()`; `client(connectionId)` the REST client (`DiscordGateway`) of a saved connection; `inspect(botToken, { name })` checks a token before saving it and answers the bot (throws `DiscordApiError`, `code` `UNREACHABLE` or Discord's own code); `gatewayFor(input)`; `use(business)`.
- `DiscordBusiness` hooks for `use()`, all optional: `gateway({ connectionId, botToken, name })` a gateway to use instead of Discord's own (answer `undefined` for the real one; subclass `DiscordGateway`); `outboundFiles(payload)` the files of an outbound message, up to ten per Discord message; `filesNotSent({ connectionId, text, count })` the words posted when files were refused or missing; `inboundFiles(refs, download)` the policy for received files (default: each file up to 25 MB); `chatLocale(connectionId)` the locale stored on a new chat (default `en-US`).
- `DiscordChannel` (a `MessagingChannel`, platform `discord`, `connectionId` the connection's id): `connect()`, `disconnect()`, `receive(event)` (what the Gateway hands over; only mentions of the bot and messages in bound threads are stored), `lifecycle(event)` (channel and server updates rename chats, deletions remove them), `connectionStatus`, and everything `MessagingChannel` offers.
- `DiscordGateway`, `DiscordApiError`, `DiscordError`, `inviteUrl(applicationId, capabilities?)` (chat's permissions, plus View Channel, Send Messages and Embed Links for `notifications`), `parseWebhookUrl`, `discordWords`, `splitMessage`, `discordSettingsSchema`, `discordWebhookSettingsSchema`.

Client, from `@nocobase/app-plugin-discord/client`: the default plugin factory registers `DiscordConnectionForm` in `connectionFormsToken` (token write-only, staff role IDs, setup steps that follow the switches: the intent and role steps only with `messaging`, an Embed Links step with `notifications`; the invite link, with the switched-on capabilities' permissions, once the connection has been tested) and `DiscordWebhookConnectionForm` for `discord-webhook` (the address write-only and required, where Discord gives it; its card names the webhook), registers no Runs card (`runs: false`: messages are pushed over the Gateway and nothing is scheduled), and tells `messagingPlatformsToken` that Discord calls a thread a Thread, so messaging's Chats card uses Discord's word. Register `messaging()` in `client/plugins.ts` alongside it. `inviteUrl` is exported too.

Connections themselves are managed through `@nocobase/app-plugin-connections`' API.

## App workflow

1. Register the plugin and the `discord` configuration section.
2. Create the connection on System settings › Integrations › Connections, or in server code with `connectionsToken.create({ platform: 'discord', name, enabled: true, settings: { staffRoleIds }, secrets: { botToken } })`, then `connectionsToken.test(id)` so its identity (the bot's id, which mentions are matched against) is known.
3. Register a `MessagingHandler` with `messagingToken.handle()` for what a message means.
4. Queue replies with `messagingToken.send(connection, { platform: 'discord', connectionId, chatId, targetMessageId, kind, text, payload })`. `targetMessageId` is the thread's id (a reply into the thread) or `channelId:messageId` (an answer to one message). Put the thread's name in `payload.threadName`: the first message into a thread that does not exist yet opens it on the root message under that name (`Support` without one). Files are read by the `outboundFiles` hook from the same payload.
5. Call `discordToken.use({...})` from a provider's `boot()` for the hooks the business needs.
6. For notifications: switch on `notifications` on a bot connection (and re-invite the bot with the new link, or grant Embed Links in its channels) or create a `discord-webhook` connection; configure the `discord` channel; keep in the business which event goes to which connection and channel (offer the channels from the route above); send `{ discord: { connectionId, channelId, title, content, url } }`.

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
