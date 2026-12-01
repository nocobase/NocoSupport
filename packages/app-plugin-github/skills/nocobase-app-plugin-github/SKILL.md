---
name: nocobase-app-plugin-github
description: Use when an App connects GitHub through @nocobase/app-plugin-github - registering the plugin and its `github` configuration section (apiUrl, webUrl for tests or GitHub Enterprise), creating or editing a GitHub connection (token, webhook secret) on System settings › Integrations › Connections or through connectionsToken, letting business records follow GitHub issues and pull requests through @nocobase/app-plugin-issue-tracking, pointing a repository's webhook at the connection or forwarding an older address into it, reading GitHub for an agent with githubToken.client(connectionId) (issue and code search within named repositories, discussions, releases, compare, files), supplying a demo gateway or a delivery notice through githubToken.use(), or working out why GitHub refuses a token, a repository or a delivery. Not for what an issue's change means to a business record (the issue-tracking handler).
---

# GitHub

`@nocobase/app-plugin-github` is GitHub as a platform. It registers the `github` connection platform with `@nocobase/app-plugin-connections` and the `github` issue tracker with `@nocobase/app-plugin-issue-tracking`, and offers a read client for everything else an agent reads on GitHub.

## Use this Skill when

- Connecting a GitHub token to an App, or letting administrators manage one on the Connections page.
- Making a business record follow a GitHub issue or pull request, or open one.
- Reading GitHub for an agent: searching issues or code in named repositories, an issue's discussion, releases, commits, files.

Not for what a change to an issue means for a business record (register an `IssueLinkHandler`, see the `nocobase-app-plugin-issue-tracking` Skill).

## Prerequisites

- `@nocobase/app-plugin-connections` and `@nocobase/app-plugin-issue-tracking` registered before it: `pnpm nocobase plugin register @nocobase/app-plugin-github` adds it to `client/plugins.ts` and `server/plugins.ts`.
- `SECRETS_KEYS` configured, or the token cannot be saved.
- The configuration section, in the App's `server/config/`: `export default defineGithubConfig()` from `@nocobase/app-plugin-github/server/config`, registered as `github`. `apiUrl` and `webUrl` point at a stand-in in tests, or at GitHub Enterprise; leave them out for github.com.
- A token: fine-grained, with Issues read and write on the repositories issues are opened in, and Contents read where code, commits and releases are read.

## Public surfaces

Server, from `@nocobase/app-plugin-github/server`:

- Connection platform `github`: secret fields `token` and `webhookSecret`; no settings. `test` stores `{ login }` as the identity. `webhook.verify` checks `X-Hub-Signature-256`; only `issues` and `pull_request` deliveries are stored.
- Tracker `github`: links under `webUrl` or `owner/repo#12`; keys `owner/repo#12` in lower case; containers are repositories; no files on new issues; `IssueGoneError` `GITHUB_NOT_FOUND` for 404 and 410.
- `githubToken` (`GithubService`): `client(connectionId, { beforeRequest })` (throws `GITHUB_NOT_CONNECTED`), `inspect(token)`, `gatewayFor({ connectionId, token, transaction, options })`, `tracker`, `apiUrl`, `webUrl`, `use(business)`.
- `GithubBusiness` hooks for `use()`, all optional: `gateway(input)` answering a `GithubGateway` (subclass it for a demonstration) or `undefined`; `delivery(connectionId)` (at most once a minute).
- `GithubGateway`, `GithubApiError` and its codes, `parseGithubRef`, `githubLabelOf`, `issueOf`, `isGithubRepo`, `scopedQuery`, `isSourcePath`.

Client, from `@nocobase/app-plugin-github/client`: the default plugin factory registers `GithubConnectionForm` in `connectionFormsToken`.

## App workflow

1. Register the plugin and the `github` configuration section.
2. Create the connection on the Connections page, or in server code with `connectionsToken.create({ platform: 'github', name, enabled: true, settings: {}, secrets: { token, webhookSecret } })`, then `connectionsToken.test(id)`.
3. In each repository, add a webhook to `/api/connections/{id}/webhook` (content type `application/json`, the same secret, events Issues and Pull requests). An App that already gave GitHub another address keeps it as a public route forwarding to `connectionsToken.receive(id, { headers, body, url })`.
4. Follow or open issues with `issueTrackingToken.follow` / `open` (`platform: 'github'`, the connection's id), and register an `IssueLinkHandler` for the record type.
5. For an agent, read through `githubToken.client(connectionId, { beforeRequest })`, and keep which repositories it may read in the App.

## Failure modes

- `GITHUB_UNAUTHORIZED`: the token is wrong or expired. `GITHUB_FORBIDDEN`: the token may not do this there, such as an organization's rule on personal tokens (`detail` says GitHub's words). `GITHUB_RATE_LIMITED`: wait. `GITHUB_UNREACHABLE`: no answer, a timeout, or a 5xx.
- A repository the token cannot see answers `GITHUB_NOT_FOUND`, as one that does not exist.
- A delivery is refused (`WEBHOOK_REFUSED`) when it is unsigned or signed with another secret, or when no `webhookSecret` is saved.

## Verification

- `POST /api/connections/{id}/test` answers `succeeded` with the token's login as the identity.
- A signed `issues` delivery stores one `connectionWebhookEvents` row; a ping stores none.
