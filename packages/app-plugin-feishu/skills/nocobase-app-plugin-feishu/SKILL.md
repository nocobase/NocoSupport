---
name: nocobase-app-plugin-feishu
description: Use when an App connects a Feishu or Lark bot through @nocobase/app-plugin-feishu - registering the plugin and its `feishu` configuration section, creating or editing a Feishu connection (App ID, App Secret, edition) on System settings › Integrations › Connections or from business code through connectionsToken, making Feishu group messages mean something to the business through a messaging handler, supplying reply files, a refused-files notice, a received-file policy, file markers, notes or a demo gateway through feishuToken.use(), calling Feishu with feishuToken.client(connectionId), or working out why a Feishu connection does not connect, receive or send. Not for what a message means to the business (the messaging handler) or for other chat platforms.
---

# Feishu

`@nocobase/app-plugin-feishu` is Feishu (and Lark) as a platform. It registers the `feishu` connection platform with `@nocobase/app-plugin-connections` and one `MessagingChannel` per Feishu connection with `@nocobase/app-plugin-messaging`. It holds the long connection, reads and sends group messages, follows group events and carries files; the business decides what a message means.

## Use this Skill when

- Connecting a Feishu or Lark custom app's bot to an App, or letting administrators manage one on the Connections page.
- Opening or continuing a business record from a Feishu mention, thread or topic.
- Giving Feishu what only the business knows: a reply's files, what to say when files were refused, which received files may be kept and how they are marked in the words, a demo gateway.

Not for the business meaning of a message (register a `MessagingHandler`, see the `nocobase-app-plugin-messaging` Skill) or for other platforms.

## Prerequisites

- `@nocobase/app-plugin-connections` and `@nocobase/app-plugin-messaging` registered before it: `pnpm nocobase plugin register @nocobase/app-plugin-feishu` adds it to `client/plugins.ts` and `server/plugins.ts`.
- `SECRETS_KEYS` configured, or the app secret cannot be saved.
- The configuration section, in the App's `server/config/`: `export default defineFeishuConfig()` from `@nocobase/app-plugin-feishu/server/config`, registered as `feishu` in `defaultAppConfigs()`. `feishu.longConnection` (`FEISHU_LONG_CONNECTION`, default on) opens the long connection in this process; `feishu.baseUrl` points at another API address, for tests.
- In the Feishu or Lark developer console: a custom app with the bot capability; the scopes `im:message.group_at_msg:readonly`, `im:message:send_as_bot`, `im:chat:readonly`, `im:message.group_msg` (messages in threads without a mention), `im:resource` and `im:message:readonly` (files); events over the long connection: `im.message.receive_v1`, `im.chat.member.bot.added_v1`, `im.chat.member.bot.deleted_v1`, `im.chat.disbanded_v1`, `im.chat.updated_v1`. Feishu saves the long-connection event setting only while a connection is live, so save the connection first.

## Public surfaces

Server, from `@nocobase/app-plugin-feishu/server`:

- Connection platform `feishu`: secret field `appSecret`; settings `{ appId, domain: 'feishu' | 'lark' }`. `test` reads the bot and stores `{ userId, name }` (open id and name) as the connection's identity. `start` opens the long connection for an enabled connection with a secret; `stop` closes it. Capability `messaging` (on by default): switched off, `start` opens nothing, messaging drops what arrives and fails what is owed (`MESSAGING_OFF`). Capability `notifications` (on by default): the `feishu` notification channel type may post cards through the bot.
- Notification channel type `feishu` (`FeishuNotificationChannel`), registered from the provider's `boot()` when the notification plugin is registered; the App configures `notification.channels.feishu: { type: feishu }`. Message `{ connectionId, chatId, title, content?, url?, linkText?, label?, color? }`: one interactive card in the group `chatId` (`oc_…`), `title` in the header with `label` as its subtitle and `color` (a Feishu header color such as `blue`, `red`, `orange`) as its template, `content` as plain text (so it mentions nobody), and a button with `linkText` (`Open` without it) to `url`. Sent with a `uuid` from the delivery, so a retry within the hour posts nothing more. Feishu's answers: rate limits (`99991400`, `230020`, `11232`) retried on the same channel after a minute; refused credentials `authentication`; a bot not in the group, without the bot capability or without permission (`230002`, `230006`, `99991672`, …) `configuration`; other codes `content`; not reached `submission_unknown`.
- `feishuToken.postableGroups(connectionId)`: the groups the bot is in, where its notifications can go, read once a minute at most per saved connection; throws `FeishuApiError` `CONNECTION_NOT_FOUND`, `NOTIFICATIONS_OFF`, or Feishu's own code.
- `feishuToken` (`FeishuService`): `channel(connectionId)`, `channels()`, `postableGroups(connectionId)`, `client(connectionId)` (the `FeishuGateway` of a saved connection), `inspect({ appId, appSecret, domain }, { name })` (throws `FeishuApiError`, `code` `UNREACHABLE` or Feishu's own code such as `10014`), `gatewayFor(input)`, `use(business)`.
- `FeishuBusiness` hooks for `use()`, all optional: `gateway(input)`, `outboundFiles(payload)` (files with `id`, `filename`, `mimeType`, `bytes`), `filesNotSent({ connectionId, text, count })`, `filePolicy()` (`{ maxFiles, maxBytes, blockedExtensions }`), `fileMarker(key)`, `notes(locale)` (`{ attachment, nonText(type) }`), `chatLocale(connectionId)`, `topicClosedCode`.
- `FeishuChannel`: `connect()`, `disconnect()`, `receive(event)`, `botRemoved`, `disbanded`, `chatUpdated`, `connectionStatus`, and everything `MessagingChannel` offers.
- `FeishuGateway`, `FeishuApiError`, `messageWords`, `messageFiles`, `feishuSettingsSchema`, `FEISHU_TOPIC_CLOSED`.

Client, from `@nocobase/app-plugin-feishu/client`: the default plugin factory registers `FeishuConnectionForm` in `connectionFormsToken` with a line under each of the `messaging` and `notifications` switches, naming its identity Bot, showing the groups the last test found the bot in (the identity's `groups`), and with no Runs card (`runs: false`: events arrive over the long connection and nothing is scheduled).

## App workflow

1. Register the plugin and the `feishu` configuration section.
2. Create the connection on the Connections page, or with `connectionsToken.create({ platform: 'feishu', name, enabled: true, settings: { appId, domain }, secrets: { appSecret } })`, then `connectionsToken.test(id)` so the bot's open id (which mentions are matched against) is known.
3. Register a `MessagingHandler` with `messagingToken.handle()`.
4. Queue replies with `messagingToken.send(connection, { platform: 'feishu', connectionId, chatId, targetMessageId, kind, text, payload })`; `targetMessageId` is the thread's root message. The `outboundFiles` hook reads files from the same payload.
5. Call `feishuToken.use({...})` from a provider's `boot()`.

## Failure modes

- `connectionStatus` is `error` with the SDK's message, or `SECRET_UNAVAILABLE` when the secret cannot be opened.
- A reply into a topic closed in Feishu (`230019`) fails at once; others retry with the messaging backoff and are recorded as `UNREACHABLE` or Feishu's code.
- Without `im:message.group_msg` Feishu sends only messages that mention the bot; without `im:message:readonly` received files are refused as `FILE_NOT_FETCHED`; an external group's files are never handed over.
- A notification to a group the bot is not in fails for good with Feishu's code (`230002`); add the bot in the group's settings under Bots.
- Several processes each open a long connection and Feishu delivers each event to one of them; set `feishu.longConnection: false` where events should not be received.
