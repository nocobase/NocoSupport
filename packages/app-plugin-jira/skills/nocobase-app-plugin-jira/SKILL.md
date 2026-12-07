---
name: nocobase-app-plugin-jira
description: Use when an App connects Jira Cloud through @nocobase/app-plugin-jira - registering the plugin, creating or editing a Jira connection (site, account email, API token, webhook secret) on System settings › Integrations › Connections or through connectionsToken, letting business records follow Jira work items through @nocobase/app-plugin-issue-tracking or open new ones with their files in Attachments, pointing a Jira webhook at the connection or forwarding an older address into it, supplying a demo client or a delivery notice through jiraToken.use(), moving an older sealed site/email/token credential into a connection, or working out why Jira refuses a credential, a project, a link or a delivery. Not for what a change to a work item means to a business record (the issue-tracking handler).
---

# Jira

`@nocobase/app-plugin-jira` is Jira Cloud as a platform. It registers the `jira` connection platform with `@nocobase/app-plugin-connections` and the `jira` issue tracker with `@nocobase/app-plugin-issue-tracking`.

## Use this Skill when

- Connecting a Jira Cloud site to an App, or letting administrators manage one on the Connections page.
- Making a business record follow a Jira work item, or open one.
- Giving Jira what only the business knows: a demonstration client, when the webhook last delivered.

Not for what a change to a work item means for a business record (register an `IssueLinkHandler`, see the `nocobase-app-plugin-issue-tracking` Skill).

## Prerequisites

- `@nocobase/app-plugin-connections` and `@nocobase/app-plugin-issue-tracking` registered before it: `pnpm nocobase plugin register @nocobase/app-plugin-jira` adds it to `client/plugins.ts` and `server/plugins.ts`.
- `SECRETS_KEYS` configured, or the token cannot be saved.
- In Atlassian: an API token of the account the connection acts as, with access to the projects issues are opened in.

## Public surfaces

Server, from `@nocobase/app-plugin-jira/server`:

- Connection platform `jira`: settings `{ site, email }`, secret fields `token` and `webhookSecret`; capability `issues`, on by default. `test` stores `{ login }` as the identity. `webhook.verify` checks `X-Hub-Signature`; only `jira:issue_*` events are stored, and none while `issues` is off. While it is off, `containers` is empty and `create` is refused with `JIRA_CAPABILITY_OFF`; links already followed are still read.
- Tracker `jira`: links `…/browse/SUP-12`, `?selectedIssue=SUP-12` or `SUP-12`; keys are issue ids; containers are project keys; files go to Attachments (`supportsFiles: true`); `IssueGoneError` `JIRA_NOT_FOUND` for 404 or another site's link.
- `jiraToken` (`JiraService`): `inspect({ site, email, token })`, `gatewayFor({ connectionId, credential, transaction })`, `tracker`, `use(business)`.
- `JiraBusiness` hooks for `use()`, all optional: `gateway(input)` answering a `JiraClient` or `undefined`; `delivery(connectionId)` (at most once a minute).
- `JiraClient`, `JiraGateway`, `JiraApiError` and its codes, `parseJiraRef`, `jiraLabelOf`, `jiraIssueOf`, `isJiraProjectKey`, `normalizeSite`, `JiraCredential`, `parseJiraCredential`, `jiraCredentialText`, `adfToMarkdown`, `markdownToAdf`, `jiraSettingsSchema`, `credentialOf`, `receivedOf`.

Client, from `@nocobase/app-plugin-jira/client`: the default plugin factory registers `JiraConnectionForm` in `connectionFormsToken`.

## App workflow

1. Register the plugin.
2. Create the connection on the Connections page, or in server code with `connectionsToken.create({ platform: 'jira', name, enabled: true, settings: { site, email }, secrets: { token, webhookSecret } })`, then `connectionsToken.test(id)`.
3. In Jira, under Settings › System › WebHooks, add a webhook to `/api/connections/{id}/webhook` with the same secret, for the issue created, updated and deleted events. An App that already gave Jira another address keeps it as a public route forwarding to `connectionsToken.receive(id, { headers, body, url })`.
4. Follow or open work items with `issueTrackingToken.follow` / `open` (`platform: 'jira'`, the connection's id), and register an `IssueLinkHandler` for the record type.

## Failure modes

- `JIRA_UNAUTHORIZED`: wrong email or token. `JIRA_FORBIDDEN`: not allowed, or rate limited (403, 429). `JIRA_UNREACHABLE`: no answer, a timeout, or a 5xx. `JIRA_REFUSED`: anything else, such as a project with no issue type a new issue can take.
- `JIRA_CAPABILITY_OFF`: the connection's Issues capability is switched off on its page; switch it on, or leave the work out.
- A work item the account cannot see answers `JIRA_NOT_FOUND`, as one that does not exist; so does a link to another site.
- A delivery is refused (`WEBHOOK_REFUSED`) when it is unsigned or signed with another secret, or when no `webhookSecret` is saved.

## Verification

- `POST /api/connections/{id}/test` answers `succeeded` with the account as the identity.
- A signed `jira:issue_updated` delivery stores one `connectionWebhookEvents` row; a comment event stores none.
