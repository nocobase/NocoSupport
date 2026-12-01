---
name: nocobase-app-plugin-connections
description: Use when an App or platform plugin needs a connection to an external platform (Discord, GitHub, Jira, Slack, a vendor API): registering a platform with its secret fields, settings schema, credential test, webhook verification or long-lived gateway; reading a connection's settings or unsealed secrets in server code; recording a sync or pull as a run with skip and backoff; receiving platform webhooks through the durable inbox; contributing a platform's settings form to System settings › Integrations › Connections; or diagnosing why a connection is paused, in error or not receiving webhooks. Not for what a platform does with its data (messages, issues, devices), which belongs to the platform plugin or the business that uses it.
---

# Connections

`@nocobase/app-plugin-connections` keeps one record per connection to an external platform, with its credentials sealed, its last test, its runs and a webhook inbox. A platform plugin supplies only what is particular to its platform and never declares its own credentials table.

## Prerequisites

- Register the plugin in the App: `pnpm nocobase plugin register @nocobase/app-plugin-connections` adds it to `client/plugins.ts` and `server/plugins.ts`. It needs the authentication, authorization and jobs services the template provides.
- `SECRETS_KEYS` must be configured, or saving a secret answers `SECRETS_NOT_CONFIGURED`. `pnpm nocobase secrets rotate` reseals every connection, since the plugin registers the `connections` secrets store.
- Administrators need the `connections` settings item: `read` opens the page and the read endpoints, `manage` creates, changes, deletes and tests. It is listed in the permission workspace under Administration › Integrations.

## Register a platform (server)

From the platform plugin's provider `boot()`, resolve `connectionPlatformsToken` from `@nocobase/app-plugin-connections/server` and register:

```ts
registry.register({
  id: 'discord', // stored on every connection; lowercase letters, digits and hyphens
  secretFields: ['botToken'], // sealed together as one document, write-only in settings
  settingsSchema: z.strictObject({ staffRoleIds: z.array(z.string()) }), // validates settings on save
  test: async (connection) => ({ identity: { id, name } }), // throws when the credentials do not work
  webhook: { verify, handle }, // optional
  start: async (connection) => {}, // optional, for a long-lived connection such as a gateway
  stop: async (connectionId) => {},
});
```

- `test` is the credential check: `POST /api/connections/{id}/test` runs it, and every `run()` runs it before its work.
- `webhook.verify(request, connection)` checks the signature, timestamp or one-time state and returns `{ externalId }` (the delivery id that makes a redelivery a duplicate), optionally `respond: { status, body }` to answer with, and `skip: true` for a request that only answers the platform, such as a URL challenge. Throwing refuses it with 401. `webhook.handle(event, connection)` runs later from the inbox; a throw retries it after 1, 5, 15 and 60 minutes, then marks it `failed`.
- `start` and `stop` are called on application start and shutdown for enabled connections, and around every change, enable, disable and delete. They run in every server process.
- The connection's webhook URL is `POST <APP_BASE_PATH>/api/connections/{connectionId}/webhook`; bodies over 1 MiB are refused.

## Use connections (server)

Resolve `connectionsToken`:

- `list(platform?)`, `get(id)`: settings, state and identity, never secrets. `open(id)`: the same with `secrets` unsealed, for server code only; it throws `ConnectionsError` `SECRET_UNAVAILABLE` when they cannot be opened.
- `create`, `update`, `remove`: an App migrating its own credentials table passes `id` to keep it. In `secrets`, a field left out keeps its value and `null` clears it.
- `run(id, kind, work)`: records a run of `kind` (such as `sync` or `pull`). It is recorded `skipped` with error `DISABLED`, `PAUSED` or `BUSY` when the connection is disabled, paused, or already running. Consecutive failures pause it for 1, 5, 15, then 60 minutes and show the error on the settings page; a success resets the count. Return `{ counts }` to show what it did.
- `test(id)`, `onChange(listener)` (created, updated, deleted), `canSeal`.
- `receive(connectionId, { headers, body, url })`: verifies and stores a webhook request as `POST /api/connections/{id}/webhook` does, answering `{ stored, duplicate, eventId, respond }`. Use it from an App route that keeps an address a platform console already points at.

Runs and handled inbox events are pruned after 30 days.

## Contribute the settings form (client)

The page is System settings › Integrations › Connections at `/settings/platform-connections`; Integrations is this plugin's own settings category (`parent: 'integrations'`), which an App renames or hides with `defineSettingsCategories()`. An App that wants the page elsewhere, such as inside a settings module of its own, registers `connections({ routes: false })` and declares the route itself with the exported `ConnectionsPage`, keeping the name `connectionsSettings`, the path and the `connections` `read` authz. A platform appears in Add connection once its server side is registered and a form is registered for it. In the platform plugin's client ServiceProvider `boot()`:

```ts
app.container.resolve(connectionFormsToken).register({
  id: 'discord',
  title: { key: 'connection.title', ns: '@nocobase/app-plugin-discord' },
  description: {
    key: 'connection.description',
    ns: '@nocobase/app-plugin-discord',
  }, // optional
  Form: DiscordConnectionForm, // receives ConnectionFormProps
  defaultSettings: { staffRoleIds: [] }, // optional
});
```

An App can register forms itself instead with `connections({ forms: [...] })` in `client/plugins.ts`. `ConnectionFormProps` carries `mode`, `connection`, `settings`/`onSettingsChange`, `secrets`/`onSecretsChange` (only what was typed), `secretsSet`, `errors` (server field errors keyed `settings.<path>`) and `disabled`; the page owns the name, the enabled switch, saving and testing. Render each secret field with `ConnectionSecretInput`, which shows Set or Not set and never the value. Bind the form's own translations with `useTranslation('<platform package>')`.

## Verify

- `GET /api/connections/platforms` lists the registered platform; `POST /api/connections` with its settings and secrets answers `secretsSet` and never a secret value.
- `POST /api/connections/{id}/test` answers `succeeded` and the connection shows state `ok` with its identity.
- A webhook with a bad signature answers 401; a valid one answers `{ data: { received: true } }` and a redelivery `duplicate: true`.
- The settings page lists the connection, its last error and its runs to a user with `connections` `read`, and offers Test, Edit and Delete only with `manage`.
