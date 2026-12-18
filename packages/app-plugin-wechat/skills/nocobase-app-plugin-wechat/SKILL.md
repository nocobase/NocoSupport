---
name: nocobase-app-plugin-wechat
description: Use when an App connects WeChat customer service through WeCom with @nocobase/app-plugin-wechat - registering the plugin and its `wechat` configuration section, creating or editing a WeCom connection (Corp ID, app secret, callback token and EncodingAESKey) on System settings › Integrations › Connections or through connectionsToken, serving WeCom's callback address (GET check with wechatToken.verifyAddress, POST into connectionsToken.receive), deciding which record a customer's message continues, supplying reply files and the refused-files words through wechatToken.use(), showing how many of WeChat's five messages are left, or working out why WeCom callbacks are refused or replies fail with WINDOW_CLOSED or TOO_MANY_MESSAGES. Not for what a message means to the business (the messaging handler) or for other chat platforms.
---

# WeCom (WeChat customer service)

`@nocobase/app-plugin-wechat` registers the `wechat` connection platform with `@nocobase/app-plugin-connections` and one `MessagingChannel` per WeCom connection with `@nocobase/app-plugin-messaging`. It verifies and decrypts callbacks, fetches messages by cursor, keeps WeChat's reply limits and carries media; the business decides what a message means.

## Use this Skill when

- Connecting a WeCom self-built app that manages customer service accounts, or letting administrators manage it on the Connections page.
- Giving WeCom a callback address and answering its checks.
- Opening or continuing a business record from a customer's messages.

## Prerequisites

- `@nocobase/app-plugin-connections` and `@nocobase/app-plugin-messaging` registered before it: `pnpm nocobase plugin register @nocobase/app-plugin-wechat`.
- `SECRETS_KEYS` configured, or the secrets cannot be saved.
- The configuration section in `server/config/`: `export default defineWechatConfig()` from `@nocobase/app-plugin-wechat/server/config`, registered as `wechat`. `wechat.schedule: false` stops the ten-minute fetch in a process; `wechat.apiBase` points at another API address, for tests.
- In WeCom's admin console: WeChat Customer Service → API with a self-built app, its Secret, trusted IPs, and API receiving settings with a Token and EncodingAESKey.

## Public surfaces

Server, from `@nocobase/app-plugin-wechat/server`:

- Platform `wechat`: secrets `appSecret`, `callbackToken`, `encodingAesKey`; settings `{ corpId }`; `test` signs in and stores `{ corpId, accounts }`; `webhook` verifies `msg_signature` and decrypts, then fetches with `sync_msg` when the inbox hands the event over. Capability `messaging` (on by default): switched off, a verified callback is answered with an empty body and not stored, nothing is fetched (the schedule skips the connection), and messaging fails what is owed (`MESSAGING_OFF`).
- `wechatToken`: `channel(connectionId)`, `channels()`, `client(connectionId)` (`WechatGateway`: `accounts()`, `contactLink(openKfId)`, `send`, `media`), `inspect({ corpId, appSecret })` (throws `WechatApiError` with WeCom's `errcode`, or `UNREACHABLE`), `verifyAddress(connectionId, { signature, timestamp, nonce, echostr })` (the decrypted `echostr` or null), `syncAll()`, `gatewayFor({ connectionId, corpId, appSecret })` (the business's hook's gateway or WeCom's own), `use(business)`.
- `WechatBusiness` hooks: `chatLocale`, `rootOf` (which thread a message continues; default the chat's latest), `outboundFiles(payload)` (`{ id, filename, mimeType, bytes }`), `filesNotSent`; `gateway({ connectionId, corpId, appSecret })` (`connectionId` null for credentials checked before saving), a `WechatGateway` subclass used in place of WeCom's for signing in, the connection test, accounts, contact links, fetching, sending and media, such as one that answers locally and never reaches WeCom, or `undefined` for WeCom's own.
- `WechatChannel`: `sync(openKfId, token?)`, `syncAll()`, `messagesLeft(chatId)`, `accounts()`, and everything `MessagingChannel` offers. A chat id is `openKfId:externalUserId`.
- `newCallbackToken()`, `newEncodingAesKey()`, `encrypt`/`decrypt`, `signature`, `wechatText`, `splitMessage`.

Client: the default plugin factory registers `WechatConnectionForm` in `connectionFormsToken`.

## App workflow

1. Register the plugin and the `wechat` configuration section.
2. Create the connection on the Connections page, or with `connectionsToken.create({ platform: 'wechat', name, enabled: true, settings: { corpId }, secrets: { appSecret, callbackToken: newCallbackToken(), encodingAesKey: newEncodingAesKey() } })`, then `connectionsToken.test(id)`.
3. Give WeCom a callback address. `POST /api/connections/{id}/webhook` takes callbacks but not WeCom's GET check, so serve an address of your own: GET answers `verifyAddress(id, query)` as plain text (403 for null); POST forwards `{ headers, body, url }` to `connectionsToken.receive(id, ...)` and answers an empty 200.
4. Register a `MessagingHandler` with `messagingToken.handle()`; bind each customer's chat to a record, since nothing WeChat says matches a contact.
5. Queue replies with `messagingToken.send(connection, { platform: 'wechat', connectionId, chatId, targetMessageId: chatId, kind, text, payload })`; files are read by `outboundFiles` from the payload.

## Failure modes

- If callbacks or address checks fail, check that the connection is enabled and its token, AES key and Corp ID are set and match WeCom. Both requests need a signature, a nonce and a Unix timestamp in seconds within 300 seconds of the server clock. Connections that only fetch on schedule can omit the callback token and AES key.
- `60020` (IP not trusted), `60030` (app visibility), `40001` (secret) from sign-in.
- `WINDOW_CLOSED` (48 hours since the customer's last message) and `TOO_MANY_MESSAGES` (five per customer message) fail a reply at once; `wechat_fail_<n>` when WeCom later reports it undelivered.

## Verification

- `POST /api/connections/{id}/test` answers `succeeded`; a signed callback lands one `connectionWebhookEvents` row and, after the inbox drains, `messagingInbound` rows for the customer's messages; `wechatCursors` keeps the cursor.
