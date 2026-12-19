---
name: nocobase-app-plugin-messaging
description: Use when an App or platform plugin takes part in two-way chat with an instant messaging platform (Feishu, Slack, Discord, Microsoft Teams, WeCom, WhatsApp) through @nocobase/app-plugin-messaging - writing a platform channel by extending MessagingChannel, registering a business handler for what a message means (opening or continuing a record from a chat thread), queueing a reply with messagingToken.send, binding a chat to a record, retrying a failed reply, or working out why a message waits, failed or was never sent. Not for a platform's protocol, signatures or credentials, which belong to the platform's own code or a connection.
---

# Messaging

`@nocobase/app-plugin-messaging` owns what every chat platform shares: storing what arrives at once and exactly once, handling it later with claims and retries, binding chats and threads to business records, and sending what is owed idempotently with retries. A platform supplies its API by extending `MessagingChannel`; a business supplies what a message means by registering a `MessagingHandler`.

## Use this Skill when

- Adding a chat platform: extend `MessagingChannel` and add the channel with `messagingToken.addChannel(channel)` when the connection becomes available.
- Making messages mean something: register one handler per subject type (such as `ticket`) with `messagingToken.handle(handler)`.
- Sending into a chat thread from business code, in the business's transaction: `messagingToken.send(connection, {...})`.
- Binding a chat to a record, requeueing what waited for that binding, or retrying a failed outbound message.

Do not use it for a platform's credentials, signatures or webhooks, and do not query or write the `messaging*` tables directly from business code except to read them.

## Public surfaces

Everything is exported from `@nocobase/app-plugin-messaging/server`.

- `messagingToken` (`MessagingService`): `addChannel`, `removeChannel?.(platform, connectionId)`, `channel(platform, connectionId)`, `channels()`, `handle(handler)`, `receive(platform, connectionId, inbound)`, `send(connection, outbound)`, `bindChat(connection, { platform, connectionId, chatId }, subject | null)`, `requeue(chatRef)`, `retry(outboundId, subject?)`, `chats(filter)`, `threads(subject)`, `drain()`, `prune()`.
- `MessagingChannel`, the abstract class a platform extends. The platform implements `platform`, `connectionId`, `app()` (its settings row; nothing is taken in or sent unless `enabled`), `send(app, target)`, `chatDetails(app, chatId, inbound)`, `senderName(app, chatId, senderId)`, `read(app, inbound, locale)`, `errorCode(error)` and `defaultLocale(app)`, and may override `rootOf`, `isPermanent`, `fetchFiles`, `refusedOf`, `fileKeys`, `refreshChat` and `byPerson`. It calls `store(inbound)` the moment a message that could concern the business arrives, `isBoundThread(rootMessageId)` to decide that, and `addChat`, `markExternal`, `renameChat`, `removeChat` and `deliveryFailed` as the platform reports chat changes. Public helpers: `drain()`, `prune()`, `bindChat`, `requeueChat`, `retry`, `senderNameOf`, `isOffline`, `messagingOff()`, `connectionStatus`.
- `MESSAGING_CAPABILITY` (`messaging`): the capability a chat platform declares on its connection platform (`capabilities: [{ id: MESSAGING_CAPABILITY }]`) so a connection can switch two-way chat off; a platform with a long-lived connection opens nothing in `start` while it is off, and a webhook platform answers a delivery with `skip`. `MESSAGING_OFF`: the `lastError` of what was owed while it was off.
- `MessagingHandler`: `subjectType`, `onMessage(context)` (required), and the optional hooks `admit`, `locale`, `onFailed`, `prepare`, `onUndelivered`, `offline`, `chatRegistered`, `chatAdded`, `chatRemoved`. `MessagingIgnored` is thrown from `onMessage` to roll its writes back and record the message as ignored.
- Tables: `messagingChats`, `messagingThreads`, `messagingInbound`, `messagingOutbound`, `messagingSenders`, every row with `platform` and `connectionId`.

- `chatSummaries(connectionId)` and `retryChat(id)` on the service, behind two routes: `GET /api/messaging/chats?connectionId=` (a connection's chats with their binding, threads, waiting and failed messages and failed replies) and `POST /api/messaging/chats/{chatId}/retry` (what waited or failed goes back to handling and failed replies are sent again). They are checked against the Connections settings item: `read` to list, `manage` to retry.
- `@nocobase/app-plugin-messaging/client`: registers the Chats card on the page of every connection whose platform form lists the `messaging` purpose, through the Connections plugin's `connectionTabsToken`. Register the client entry in `client/plugins.ts` after `connections()`. It also binds `messagingPlatformsToken`, where a platform plugin's client registers `{ platform, thread }` from its provider's `boot()`: what the platform calls a thread (Thread on Discord), shown on the Chats card in place of messaging's own word.

Pages over what a chat means to the business, such as which customer a channel belongs to, belong to the App.

## App workflow

1. Register the plugin: `pnpm nocobase plugin register @nocobase/app-plugin-messaging`.
2. Register the business handler from a provider's `boot()`:

   ```ts
   container.resolve(messagingToken).handle({
     subjectType: 'ticket',
     admit: async ({ chat }) =>
       chat.subjectId ? undefined : { wait: 'GROUP_NOT_BOUND' },
     onMessage: async ({ connection, thread, words, sender }) => {
       // Write in `connection`; answer what the message went on.
       return { subject: { type: 'ticket', id }, resultId: entryId };
     },
   });
   ```

3. For webhook platforms, register existing connections with `addChannel` in `start()`. Subscribe to `connections.onChange` for new connections and call `removeChannel?.(platform, connectionId)` on deletion when supported. Clear the cached channel on deletion and unsubscribe on shutdown. The plugin's job drains every channel every 5 seconds and once at shutdown, and prunes hourly; a channel never schedules its own drain.
4. Queue replies with `send(connection, { key, platform, connectionId, chatId, targetMessageId, kind, text, subject, resultId, payload })` inside the transaction that wrote what they send.

## How a message is handled

`store` keeps the message once (unique per platform, connection and message id) and starts a drain. Handling claims the row, registers its chat on first sight (`chatDetails`, then `chatRegistered`), asks the first handler's `admit` in a transaction (a `{ wait }` keeps it `waiting` until `requeue`), reads its words and files, ignores it as `EMPTY` when it says nothing, names its sender, finds its thread, and calls `onMessage` of the thread's subject type (or the first handler for a new thread) in one transaction. The outcome binds a new thread and records `handled` with `subjectType`, `subjectId`, `resultId`, `senderName` and `refusedFiles`. A throw retries after 1, 5, 15 and 60 minutes, then leaves it `failed` and calls `onFailed`.

Outbound rows are sent oldest first. `prepare` of the subject type's handler may reword one just before it is sent (stored, so a retry does not ask again); a chat the handler calls `offline` is recorded as sent with `offline:<id>`; a failure retries on the same backoff unless `isPermanent`, and a final failure calls `onUndelivered`.

While a connection has its `messaging` capability switched off (read from the connection as saved now; never for a platform that declares none), `store` drops what arrives, nothing is handed to the business (what was stored before waits until it is on again), and what is owed fails at once with `MESSAGING_OFF` and `onUndelivered`.

## Ownership

The plugin owns the five tables and the engine. The business owns what a message means, who a sender is among its people, files stored on its records, wording, and which chats are demonstration data. The platform owns its protocol.

## Verification

- `pnpm --filter @nocobase/app-plugin-messaging test` exercises the engine against a real database with an in-memory platform.
- In the App, a message stored with `store` shows as `handled` in `messagingInbound` after `channel.drain()`, with its thread in `messagingThreads`; a queued reply shows as `sent` in `messagingOutbound`.
