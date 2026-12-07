---
name: nocobase-app-plugin-nocobase-studio
description: Use when an App connects a NocoBase Studio server through @nocobase/app-plugin-nocobase-studio - registering the plugin, creating or editing a Studio connection (server address with its application path, API key, default owner) on System settings › Integrations › Connections or through connectionsToken, letting business records follow Studio issues through @nocobase/app-plugin-issue-tracking (platform `studio`), opening a Studio issue with an owner matched by email and attachments, listing Studio's people with studioToken.members(), supplying a demo client through studioToken.use(), or working out why Studio refuses a key, a project or a new issue's owner (STUDIO_OWNER_REQUIRED). Not for what an issue's change means to a business record (the issue-tracking handler), and not for using Studio itself from a terminal.
---

# NocoBase Studio

`@nocobase/app-plugin-nocobase-studio` is NocoBase Studio as a platform. It registers the `studio` connection platform with `@nocobase/app-plugin-connections` and the `studio` issue tracker with `@nocobase/app-plugin-issue-tracking`.

## Use this Skill when

- Connecting a Studio server to an App, or letting administrators manage one on the Connections page.
- Making a business record follow a Studio issue, or open one with an owner and files.

Not for what a change to an issue means for a business record (register an `IssueLinkHandler`, see the `nocobase-app-plugin-issue-tracking` Skill).

## Prerequisites

- `@nocobase/app-plugin-connections` and `@nocobase/app-plugin-issue-tracking` registered before it: `pnpm nocobase plugin register @nocobase/app-plugin-nocobase-studio`.
- `SECRETS_KEYS` configured, or the API key cannot be saved.
- An API key made in Studio (Settings › API keys). A person's key owns the issues it opens; an organization key owns nothing, so a new issue needs a matching email or a default owner.

## Public surfaces

Server, from `@nocobase/app-plugin-nocobase-studio/server`:

- Connection platform `studio`: settings `{ server, defaultOwner }`, secret field `token`; capability `issues`, on by default. `test` stores `{ login }`. No webhook. While `issues` is off, `containers` is empty and `create` is refused with `STUDIO_CAPABILITY_OFF`; links already followed are still read.
- Tracker `studio`: links to `/issues/`, `/my-issues/` or `/projects/<id>/issues/` pages, or `PM-12`; keys are issue ids; containers are project ids; files supported; `IssueGoneError` `STUDIO_NOT_FOUND` for 404 or a link to another server.
- `studioToken` (`StudioService`): `inspect({ server, token })`, `members(connectionId)` (throws `STUDIO_NOT_CONNECTED`), `membersFor(credential)`, `gatewayFor({ connectionId, credential, transaction })`, `tracker`, `use(business)`.
- `StudioBusiness`: `gateway(input)` answering a `StudioClient` (implement it for a demonstration) or `undefined`.
- `StudioClient`, `StudioGateway`, `StudioApiError` and its codes, `parseStudioRef`, `studioLabelOf`, `studioIssueOf`, `normalizeServer`, `isStudioProjectId`, `parseStudioCredential`, `studioCredentialText`, `studioSettingsSchema`.

Client, from `@nocobase/app-plugin-nocobase-studio/client`: the default plugin factory registers `StudioConnectionForm` in `connectionFormsToken`.

## App workflow

1. Register the plugin.
2. Create the connection on the Connections page, or with `connectionsToken.create({ platform: 'studio', name, enabled: true, settings: { server, defaultOwner: null }, secrets: { token } })`, then `connectionsToken.test(id)`.
3. Follow or open issues with `issueTrackingToken.follow` / `open` (`platform: 'studio'`, the connection's id, `ownerEmail` for the person the issue is for), and register an `IssueLinkHandler` for the record type.

## Failure modes

- `STUDIO_UNAUTHORIZED`: the key is wrong, revoked, or the session route answered nobody. `STUDIO_UNREACHABLE`: no answer, 429 or 5xx, or the address is not Studio's API (check the application path).
- `STUDIO_OWNER_REQUIRED`: an organization key opened an issue with no matching email and no default owner.
- `STUDIO_CAPABILITY_OFF`: the connection's Issues capability is switched off on its page; switch it on, or leave the work out.
- A link to another server is refused as `STUDIO_NOT_FOUND`.

## Verification

- `POST /api/connections/{id}/test` answers `succeeded` with the key's login as the identity.
- A followed issue's link is read again within minutes by a `sync` run of the connection.
