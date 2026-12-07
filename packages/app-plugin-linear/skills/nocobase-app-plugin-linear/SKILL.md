---
name: nocobase-app-plugin-linear
description: Use when an App connects Linear through @nocobase/app-plugin-linear - registering the plugin and its `linear` configuration section (apiUrl, webUrl for tests), creating or editing a Linear connection (API key, webhook signing secret) on System settings › Integrations › Connections or through connectionsToken, letting business records follow Linear issues or open new ones (with files uploaded to Linear's storage) through @nocobase/app-plugin-issue-tracking, pointing a Linear webhook at the connection or forwarding an older address into it, supplying a demo client or a delivery notice through linearToken.use(), or working out why Linear refuses a key, a team or a delivery. Not for what an issue's change means to a business record (the issue-tracking handler).
---

# Linear

`@nocobase/app-plugin-linear` is Linear as a platform. It registers the `linear` connection platform with `@nocobase/app-plugin-connections` and the `linear` issue tracker with `@nocobase/app-plugin-issue-tracking`.

## Use this Skill when

- Connecting a Linear API key to an App, or letting administrators manage one on the Connections page.
- Making a business record follow a Linear issue, or open one in a team.
- Supplying a demonstration client that never reaches Linear.

Not for what a change to an issue means for a business record (register an `IssueLinkHandler`, see the `nocobase-app-plugin-issue-tracking` Skill).

## Prerequisites

- `@nocobase/app-plugin-connections` and `@nocobase/app-plugin-issue-tracking` registered before it: `pnpm nocobase plugin register @nocobase/app-plugin-linear` adds it to `client/plugins.ts` and `server/plugins.ts`.
- `SECRETS_KEYS` configured, or the key cannot be saved.
- The configuration section, in the App's `server/config/`: `export default defineLinearConfig()` from `@nocobase/app-plugin-linear/server/config`, registered as `linear`. `apiUrl` and `webUrl` point at a stand-in in tests; leave them out otherwise.
- A personal API key from Linear's Settings › Account › Security & access.

## Public surfaces

Server, from `@nocobase/app-plugin-linear/server`:

- Connection platform `linear`: secret fields `token` and `webhookSecret`; no settings; capability `issues`, on by default. `test` stores `{ login }` as the identity. `webhook.verify` checks `Linear-Signature` and the delivery's timestamp; only `Issue` deliveries are stored, and none while `issues` is off. While it is off, `containers` is empty and `create` is refused with `LINEAR_CAPABILITY_OFF`; links already followed are still read.
- Tracker `linear`: links under `webUrl` or `ENG-123`; keys are issue ids in lower case; containers are team keys; files on new issues go to Linear's storage; `IssueGoneError` `LINEAR_NOT_FOUND` for a missing issue or team.
- `linearToken` (`LinearService`): `inspect(token)`, `gatewayFor({ connectionId, token, transaction })`, `tracker`, `apiUrl`, `webUrl`, `use(business)`.
- `LinearBusiness` hooks for `use()`, all optional: `gateway(input)` answering a `LinearClient` or `undefined`; `delivery(connectionId)` (at most once a minute).
- `LinearClient` (`viewer`, `repository`, `repositories`, `issue`, `createIssue`, `assignees`, `uploadFile`), `LinearGateway`, `LinearApiError` and its codes, `parseLinearRef`, `linearLabelOf`, `linearIssueOf`, `isLinearTeamKey`, `withUploadedFiles`.

Client, from `@nocobase/app-plugin-linear/client`: the default plugin factory registers `LinearConnectionForm` in `connectionFormsToken`.

## App workflow

1. Register the plugin and the `linear` configuration section.
2. Create the connection on the Connections page, or in server code with `connectionsToken.create({ platform: 'linear', name, enabled: true, settings: {}, secrets: { token, webhookSecret } })`, then `connectionsToken.test(id)`.
3. In Linear's Settings › API › Webhooks, add a webhook to `/api/connections/{id}/webhook` for Issue events, and save its signing secret as `webhookSecret`. An App that already gave Linear another address keeps it as a public route forwarding to `connectionsToken.receive(id, { headers, body, url })`.
4. Follow or open issues with `issueTrackingToken.follow` / `open` (`platform: 'linear'`, the connection's id, a team key as the container), and register an `IssueLinkHandler` for the record type.

## Failure modes

- `LINEAR_UNAUTHORIZED`: the key is wrong or revoked. `LINEAR_FORBIDDEN`: the key may not do this, or Linear's rate limit. `LINEAR_UNREACHABLE`: no answer, a timeout, or a 5xx. `LINEAR_REFUSED`: anything else, such as a failed upload.
- `LINEAR_CAPABILITY_OFF`: the connection's Issues capability is switched off on its page; switch it on, or leave the work out.
- A delivery is refused (`WEBHOOK_REFUSED`) when it is unsigned, signed with another secret, more than five minutes old, or when no `webhookSecret` is saved.

## Verification

- `POST /api/connections/{id}/test` answers `succeeded` with the key's login as the identity.
- A signed `Issue` delivery stores one `connectionWebhookEvents` row; a `Comment` delivery stores none.
