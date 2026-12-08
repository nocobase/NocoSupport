---
name: nocobase-app-plugin-teams
description: Use when an App connects a Microsoft Teams bot through @nocobase/app-plugin-teams - registering the plugin and its `teams` configuration section, creating or editing a Teams connection (App ID, tenant, client secret, multi-tenant) on System settings › Integrations › Connections or from business code through connectionsToken, pointing an Azure Bot's messaging endpoint at the connection's webhook or forwarding an older address into it, making Teams messages mean something to the business through a messaging handler, supplying reply files, a refused-files notice, an inbound file policy, an activity notice or its own Bot Framework and Graph clients through teamsToken.use(), building the Teams app package, or working out why a Teams connection does not receive or send. Not for what a message means to the business (the messaging handler) or for other chat platforms.
---

# Microsoft Teams

`@nocobase/app-plugin-teams` is Microsoft Teams as a platform. It registers the `teams` connection platform with `@nocobase/app-plugin-connections` and one `MessagingChannel` per Teams connection with `@nocobase/app-plugin-messaging`. It verifies the activities Microsoft delivers, reads and sends channel messages, carries images inline and documents through Graph; the business decides what a message means.

## Use this Skill when

- Connecting an Azure Bot to an App, or letting administrators manage one on the Connections page.
- Opening or continuing a business record from a Teams mention or thread.
- Giving Teams what only the business knows: a reply's files, what to say when files were refused, which received files may be kept, when the endpoint was last reached, and clients of its own for a connection (one that answers locally and never reaches Microsoft).

Not for the business meaning of a message (register a `MessagingHandler`, see the `nocobase-app-plugin-messaging` Skill) or for credentials of other platforms.

## Prerequisites

- `@nocobase/app-plugin-connections` and `@nocobase/app-plugin-messaging` registered before it: `pnpm nocobase plugin register @nocobase/app-plugin-teams` adds it to `client/plugins.ts` and `server/plugins.ts`. Its migration creates `teamsChannels`.
- `SECRETS_KEYS` configured, or the client secret cannot be saved.
- The configuration section, in the App's `server/config/`: `export default defineTeamsConfig()` from `@nocobase/app-plugin-teams/server/config`, registered as `teams` in `defaultAppConfigs()`. `loginUrl`, `keysUrl` and `graphUrl` point at stand-ins in tests; leave them out otherwise. A `loginUrl` also allows plain-HTTP service addresses, so never set it in production.
- In Azure: a single-tenant Azure Bot with the Microsoft Teams channel, its App ID, tenant ID and a client secret. The messaging endpoint is public over HTTPS: `<origin><base path>/api/connections/{connectionId}/webhook`, or an older address the App forwards.
- For channel documents: `Sites.Selected` consent and a write grant on each channel's site; the app package asks for `ChannelMessage.Read.Group` and `File.Read.Group`.

## Public surfaces

Server, from `@nocobase/app-plugin-teams/server`:

- Connection platform `teams`: secret field `appSecret`; settings `{ appId, tenantId, multiTenant }`. `test` signs the bot in and stores `{ appId, tenantId, fileConsent }` as the identity. `webhook.verify` checks the Bot Framework token for the app id and the activity's service address and answers a hashed `externalId`; `webhook.handle` hands the activity to the channel. Capability `messaging` (on by default): switched off, a verified delivery is answered and not stored, one stored before is dropped, and messaging fails what is owed (`MESSAGING_OFF`).
- `teamsToken` (`TeamsService`): `channel(connectionId)`, `channels()`, `inspect({ appId, appSecret, tenantId, multiTenant })` (throws `TeamsApiError`, `code` `UNREACHABLE` or Microsoft's own, such as `AADSTS7000215`), `verify(connectionId, { authorization, body })`, `fileConsent(connectionId)` (`notGranted`, `consented`, `unavailable`), `appPackage({ appId, origin })`, `gatewayFor(credentials)` and `graphFor(credentials)` (each the business's hook's client or Microsoft's own), `use(business)`.
- `TeamsBusiness` hooks for `use()`, all optional: `chatLocale(connectionId)`; `outboundFiles({ fileIds })` answering `{ files: [{ id, filename, mimeType, bytes }] }`; `filesNotSent({ connectionId, text, count })`; `inboundFiles(refs, download)` (default: each file up to 25 MB); `activity(connectionId)` (at most once a minute); `gateway(input)` and `graph(input)`, where `input` is `{ connectionId, appId, appSecret, tenantId, multiTenant }` (`connectionId` null for credentials checked before saving; Graph's always single-tenant), answering a `TeamsGateway` or `TeamsGraph` subclass used in place of Microsoft's for signing in, the connection test, members, channel names, posts, file consent and documents, or `undefined` for Microsoft's own. Give both, so neither reaches Microsoft.
- `TeamsChannel`: `receive(activity)`, `fileConsent()`, and everything `MessagingChannel` offers.
- `TeamsGateway`, `TeamsInboundVerifier`, `TeamsGraph`, `TeamsApiError`, `teamsAppPackage`, `teamsManifest`, `teamsWords`, `fitMessage`, `inlineImage`, `teamsSettingsSchema`.

Client, from `@nocobase/app-plugin-teams/client`: the default plugin factory registers `TeamsConnectionForm` in `connectionFormsToken`.

## App workflow

1. Register the plugin and the `teams` configuration section.
2. Create the connection on System settings › Integrations › Connections, or in server code with `connectionsToken.create({ platform: 'teams', name, enabled: true, settings: { appId, tenantId, multiTenant: false }, secrets: { appSecret } })`, then `connectionsToken.test(id)`.
3. Point the Azure Bot's messaging endpoint at `/api/connections/{id}/webhook`. An App that already gave administrators another address keeps it as a public route forwarding to `connectionsToken.receive(id, { headers, body, url })` and answering 200, or 401 when it throws `WEBHOOK_REFUSED`.
4. Register a `MessagingHandler` with `messagingToken.handle()`, and queue replies with `messagingToken.send(connection, { platform: 'teams', connectionId, chatId, targetMessageId, kind, text, payload })`; `targetMessageId` is the thread's id, and `payload.fileIds` names files the `outboundFiles` hook reads.
5. Offer the app package (`teamsToken.appPackage`) for upload to Teams.

## Ownership

The plugin owns the platform registration, the webhook's checks, the channel, `teamsChannels`, the configuration factory and the form. The App owns its handler, its hooks, which connection a business uses, any older public address it forwards, and any page of its own over a connection.

## Failure modes

- The webhook answers 401 (`WEBHOOK_REFUSED`, `TEAMS_TOKEN_REFUSED`) for a token that is not the Bot Framework's, not for this app id, expired, or for another service address; 404 for a disabled connection.
- A reply into a channel never seen answers `CHANNEL_UNKNOWN`; statuses other than 0, 412, 429, 502, 503 and 504 fail at once; Graph 5xx retries.
- Documents need `Sites.Selected` (`SITES_SELECTED_REQUIRED`); without it they are recorded as not fetched and the words still arrive.
- Teams takes no idempotency key: a lost answer to a post can repeat a message on retry.

## Verification

- `POST /api/connections/{id}/test` answers `succeeded`.
- A mention of the bot in a channel stores one `messagingInbound` row with the connection's id and a `teamsChannels` row; chatter without a mention stores nothing.
