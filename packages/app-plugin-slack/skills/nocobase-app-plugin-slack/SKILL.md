---
name: nocobase-app-plugin-slack
description: Use when an App connects a Slack app through @nocobase/app-plugin-slack - registering the plugin and its `slack` configuration section, creating or editing a Slack connection (bot token, app-level token) on System settings › Integrations › Connections or from business code through connectionsToken, making Slack messages mean something to the business through a messaging handler, supplying reply words and files, a refused-files notice, an inbound file policy or a demo gateway through slackToken.use(), reading Slack over the Web API with slackToken.client(connectionId), or working out why a Slack connection does not connect, receive or send. Not for what a message means to the business (the messaging handler) or for other chat platforms.
---

# Slack

`@nocobase/app-plugin-slack` is Slack as a platform. It registers the `slack` connection platform with `@nocobase/app-plugin-connections` and one `MessagingChannel` per Slack connection with `@nocobase/app-plugin-messaging`. It holds the Socket Mode connection, reads and sends messages in threads and carries files; the business decides what a message means.

## Use this Skill when

- Connecting a Slack app to an App, or letting administrators manage one on the Connections page.
- Opening or continuing a business record from a Slack mention or thread.
- Giving Slack what only the business knows: a reply's words and files, what to say when files were refused, which received files may be kept, a demo gateway.
- Reading Slack channels and people from server code without Socket Mode.

## Prerequisites

- `@nocobase/app-plugin-connections` and `@nocobase/app-plugin-messaging` registered before it: `pnpm nocobase plugin register @nocobase/app-plugin-slack` adds it to `client/plugins.ts` and `server/plugins.ts`.
- `SECRETS_KEYS` configured, or the tokens cannot be saved.
- The configuration section, in the App's `server/config/`: `export default defineSlackConfig()` from `@nocobase/app-plugin-slack/server/config`, registered as `slack` in `defaultAppConfigs()`. `slack.socketMode` (`SLACK_SOCKET_MODE`, default on) opens Socket Mode in this process; `slack.apiUrl` points at another API address, for tests.
- In Slack: an app made from the manifest the connection form shows (Socket Mode on; scopes `app_mentions:read`, `chat:write`, `channels:read`, `groups:read`, `users:read`, `channels:history`, `groups:history`, `files:read`, `files:write`; the message, mention and channel events), an app-level token with `connections:write`, and the app installed to the workspace.

## Public surfaces

Server, from `@nocobase/app-plugin-slack/server`:

- Connection platform `slack`: secret fields `botToken`, `appToken`; no settings. `test` checks both and stores `{ userId, name, teamId, teamName }` as the connection's identity. `start` opens Socket Mode for an enabled connection with both tokens; `stop` closes it. Capability `messaging` (on by default): switched off, `start` opens nothing, messaging drops what arrives and fails what is owed (`MESSAGING_OFF`). Capability `notifications` (on by default): the `slack` notification channel type may post through the bot.
- Notification channel type `slack` (`SlackNotificationChannel`), registered from the provider's `boot()` when the notification plugin is registered; the App configures `notification.channels.slack: { type: slack }`. Message `{ connectionId, channelId, title, content?, url?, linkText?, label?, color? }`: one message in the channel `channelId` (`C…`), `label` as a context line above `title` (a header block), `content` as a plain-text section (so it mentions nobody), a button with `linkText` (`Open` without it) to `url`, and `color` (`#rrggbb`) as the bar beside it: the header stays above as the message's own block and the rest goes inside an attachment, so the title shows once. The message's `text`, what a notification says, is the title escaped. Slack has no idempotency key: a lost answer is `submission_unknown` and not posted again. The delivery log files it under the channel id.
- `slackToken.postableChannels(connectionId)`: the channels the bot is a member of, where its notifications can go, read once a minute at most per saved connection; throws `SlackApiError` `CONNECTION_NOT_FOUND`, `NOTIFICATIONS_OFF`, `BOT_TOKEN_MISSING`, or Slack's own code.
- `slackToken` (`SlackService`): `channel(connectionId)`, `channels()`, `postableChannels(connectionId)`, `client(connectionId)` (a `SlackGateway`), `inspect({ botToken, appToken }, { name, teamName })` (throws `SlackApiError` with `code` and `field`), `gatewayFor(input)`, `use(business)`.
- `SlackBusiness` hooks, all optional: `gateway(input)`, `outboundText(text)`, `outboundFiles(payload)`, `filesNotSent({ connectionId, text, count })`, `inboundFiles(refs, download)` (each ref has `fallbackName`; `download(ref, maxBytes)` answers a named `File` or throws `FILE_TOO_LARGE` / `FILE_NOT_FETCHED`), `chatLocale(connectionId)`.
- `SlackChannel` (platform `slack`): `connect()`, `disconnect()`, `receive(event)`, `channelChanged(event)`, `connectionStatus`, and everything `MessagingChannel` offers.
- `SlackGateway` (`notify()` posts a notification's blocks), `SlackApiError`, `slackWords`, `mentionedUsers`, `slackSettingsSchema`, `SLACK_CHANNEL_EVENTS`.

Client, from `@nocobase/app-plugin-slack/client`: the default plugin factory registers `SlackConnectionForm` in `connectionFormsToken` with a line under each of the `messaging` and `notifications` switches, naming its identity Bot, showing the channels the last test found the bot in (the identity's `channels`), and with no Runs card (`runs: false`: events arrive over Socket Mode and nothing is scheduled); it tells `messagingPlatformsToken` what Slack calls a thread, so register `messaging()` in `client/plugins.ts` alongside it.

## App workflow

1. Register the plugin and the `slack` configuration section.
2. Create the connection on System settings › Integrations › Connections, or in server code with `connectionsToken.create({ platform: 'slack', name, enabled: true, settings: {}, secrets: { botToken, appToken } })`, then `connectionsToken.test(id)` so its identity (the bot's id and the workspace, which mentions and colleagues are told by) is known.
3. Register a `MessagingHandler` with `messagingToken.handle()`.
4. Queue replies with `messagingToken.send(connection, { platform: 'slack', connectionId, chatId, targetMessageId, kind, text, payload })`; `targetMessageId` is the thread's first message id, `channel:ts`.
5. Call `slackToken.use({...})` from a provider's `boot()` for the hooks the business needs.

## Failure modes

- `connectionStatus` is `error` with the SDK's message, or `SECRET_UNAVAILABLE` when the tokens cannot be opened.
- `channel_not_found`, `is_archived` and `msg_too_long` fail an outbound message at once; other codes retry with the messaging backoff (`not_in_channel` until the bot is invited, `missing_scope` until the app is reinstalled with the scope).
- A file Slack answers with its sign-in page is refused as `missing_scope` (the app lacks `files:read`).
- Several processes each open Socket Mode; Slack delivers each event to one of them, and a repeated event is stored once by its id. Set `slack.socketMode: false` where events should not be received.
