---
name: nocobase-app-plugin-whatsapp
description: Use when an App connects a WhatsApp Business number on Meta's Cloud API through @nocobase/app-plugin-whatsapp - registering the plugin and its `whatsapp` configuration section, creating or editing a WhatsApp connection (access token, app secret, verify token, phone number ID, business account ID) on System settings › Integrations › Connections or from business code through connectionsToken, serving Meta's callback address (GET subscription check and POST deliveries), making WhatsApp messages mean something to the business through a messaging handler and whatsappToken.use() hooks (thread root, chat binding, reply files), copying, listing and sending message templates, or working out why a WhatsApp connection does not receive or send. Not for what a message means to the business (the messaging handler) or for other chat platforms.
---

# WhatsApp

`@nocobase/app-plugin-whatsapp` is WhatsApp Business on Meta's Cloud API as a platform. It registers the `whatsapp` connection platform with `@nocobase/app-plugin-connections` and one `MessagingChannel` per WhatsApp connection with `@nocobase/app-plugin-messaging`. It verifies and reads Meta's deliveries, sends text, files and templates, and copies the business account's templates; the business decides what a message means.

## Use this Skill when

- Connecting a WhatsApp number to an App, or letting administrators manage one on the Connections page.
- Opening or continuing a business record from a customer's WhatsApp message.
- Giving WhatsApp what only the business knows: which record a message continues, which company a number is, a reply's files, what to say when files were refused or a message has no words.
- Sending a message template past the 24-hour window.

Not for the business meaning of a message (register a `MessagingHandler`, see the `nocobase-app-plugin-messaging` Skill) or for credentials of other platforms.

## Prerequisites

- `@nocobase/app-plugin-connections` and `@nocobase/app-plugin-messaging` registered before it: `pnpm nocobase plugin register @nocobase/app-plugin-whatsapp` adds it to `client/plugins.ts` and `server/plugins.ts`. Its migration creates `whatsappTemplates`.
- `SECRETS_KEYS` configured, or the secrets cannot be saved.
- The configuration section, in the App's `server/config/`: `export default defineWhatsappConfig()` from `@nocobase/app-plugin-whatsapp/server/config`, registered as `whatsapp` in `defaultAppConfigs()`. `whatsapp.graphBase` points at another Graph API address, for tests; `whatsapp.templateSyncMinutes` (default 60, 0 off) sets the scheduled template copy.
- In Meta's developer dashboard: a Business app with WhatsApp, a number, a system user's permanent access token, the app secret, and a public HTTPS callback address.

## Public surfaces

Server, from `@nocobase/app-plugin-whatsapp/server`:

- Connection platform `whatsapp`: secret fields `accessToken`, `appSecret`, `verifyToken`; settings `{ phoneNumberId: string, wabaId?: string | null }`. `test` reads the number and stores `{ name, displayPhone, qualityRating }` as the identity. `webhook.verify` checks `X-Hub-Signature-256` with the app secret (the delivery's `externalId` is the body's SHA-256); `webhook.handle` hands messages and statuses for the connection's number to its channel. Capability `messaging` (on by default): switched off, a verified delivery is answered and not stored, one stored before is dropped, and messaging fails what is owed (`MESSAGING_OFF`). The scheduled template copy skips such a connection.
- `whatsappToken` (`WhatsappService`): `channel(connectionId)`, `channels()`, `inspect({ accessToken, appSecret }, phoneNumberId)` (throws `ChannelError`, `reason` `network`, `http_<status>` or `meta_<code>`), `cloudApi(credentials)` (the business's `gateway` hook's client or Meta's own), `newVerifyToken()`, `verifySubscription(connectionId, { mode, verifyToken, challenge })` (the challenge to answer, or null), `syncTemplates(connectionId)` (a `templates` run; null without `wabaId`), `templateSync(connectionId)` (`{ syncedAt, error }` from those runs), `templates(connectionId)` (with `variables` and `obstacle`), `fillTemplate(connectionId, templateId, values)` (`{ content, payload, missing }`, null when it cannot be sent), `lastWebhookAt(connectionId)`, `use(business)`.
- `WhatsappBusiness` hooks for `use()`, all optional: `chatLocale(connectionId)`; `threadRoot({ connectionId, chatId, messageId })` the message a received message hangs off (default: itself, a new thread); `chatSubject({ connectionId, chatId, waId, profileName })` what a new conversation is bound to, with `data` for `chatRegistered`; `nonTextWords({ type, locale })`; `outboundFiles({ fileIds })` the files by id; `filesNotSent({ connectionId, text, count })`; `gateway({ connectionId, accessToken, appSecret })` (`connectionId` null for credentials checked before saving), a `WhatsAppChannel` used in place of Meta's Cloud API for the number's standing (the connection test), sending and media, such as one that answers locally and never reaches Meta, or `undefined` for Meta's own; templates are still copied and sent through Meta's Graph API.
- `WhatsappChannel` (platform `whatsapp`): `receive(message)`, `status(update)`, `cloudApiOf(app)` and everything `MessagingChannel` offers.
- The Cloud API layer and helpers: `cloudApiChannel`, `webhookEvents`, `verifySignature`, `ChannelError`, `GRAPH_BASE`, `whatsappText`, `phoneDigits`, `templateVariables`, `templateObstacle`, `renderTemplate`, `templateMessage`, `templateValue`.

Client, from `@nocobase/app-plugin-whatsapp/client`: the default plugin factory registers `WhatsappConnectionForm` in `connectionFormsToken`.

No HTTP routes of its own.

## App workflow

1. Register the plugin and the `whatsapp` configuration section.
2. Create the connection on the Connections page, or in server code with `connectionsToken.create({ platform: 'whatsapp', name, enabled: true, settings: { phoneNumberId, wabaId }, secrets: { accessToken, appSecret, verifyToken: whatsappToken.newVerifyToken() } })`, then `connectionsToken.test(id)`.
3. Give Meta a callback address. `POST /api/connections/{id}/webhook` takes deliveries, but Meta first checks the address with a GET the connections route does not take, so serve both at an address of the App's own: the GET answers `whatsappToken.verifySubscription(id, { mode: hub.mode, verifyToken: hub.verify_token, challenge: hub.challenge })` as plain text (403 on null), and the POST forwards `{ headers, body, url }` to `connectionsToken.receive(id, ...)` and answers 200 (401 on `WEBHOOK_REFUSED`). Deliveries are handled from the inbox shortly after.
4. Register a `MessagingHandler` with `messagingToken.handle()` and call `whatsappToken.use({...})` from a provider's `boot()` for the hooks the business needs; without `threadRoot` every message starts a thread of its own.
5. Queue replies with `messagingToken.send(connection, { platform: 'whatsapp', connectionId, chatId, targetMessageId, kind, text, payload })`; files go in `payload.fileIds`, a template as `fillTemplate(...).payload`.

## Ownership

The plugin owns the platform registration, the channel, the template table and copy, the configuration factory and the form. The App owns its handler and hooks, which connection a business uses, its callback address, and any page of its own over a connection.

## Failure modes

- A delivery refused with 401: the app secret is not the one Meta signs with, or the connection has no secrets yet (an App moving older secrets in reseals them at start).
- A reply failed with `meta_131047`: the 24-hour window is closed; only a template reaches the customer. `meta_132015` and similar template errors fail at once; rate limits (`meta_131056`, `meta_130429`) retry with the messaging backoff.
- `templateSync().error` holds the last failed copy's error; a scheduled copy is skipped while the connection is disabled or paused.

## Verification

- `GET /api/connections/platforms` lists `whatsapp`; `POST /api/connections/{id}/test` answers `succeeded` and the identity names the number.
- A signed delivery to the App's callback address stores one `connectionWebhookEvents` row, then one `messagingInbound` row with the connection's id.
- A reply queued for a customer within 24 hours is sent; a template payload sends a template.
