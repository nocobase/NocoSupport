# @nocobase/app-plugin-github

GitHub as an issue tracker: the `github` connection platform (token, webhook secret, test, signed webhook), the `github` issue tracker of `@nocobase/app-plugin-issue-tracking` (issues and pull requests by link or `owner/repo#12`, repositories, assignees, new issues), and a read client for agents (searches, discussions, releases, commits, code).

## What it provides

- Server (`./server`): the connection platform and tracker, `githubToken` (`client(connectionId)`, `inspect(token)`, `gatewayFor`, `use(business)`), `GithubGateway`, `GithubApiError` and the link helpers. No HTTP routes and no tables: deliveries go to `POST /api/connections/{id}/webhook`.
- Configuration (`./server/config`): `defineGithubConfig()`, registered by the App as its `github` section: `apiUrl`, `webUrl` (tests, GitHub Enterprise).
- Capabilities `issues`, `pullRequests` and `code`, switched on the connection's page: the setup steps ask only for what they need, a test checks the token's permissions for each, and what is off is not done.
- Client (`./client`): the GitHub form on System settings › Integrations › Connections.
- The Skill `skills/nocobase-app-plugin-github`.

See the Contract section of `AGENTS.md` for the design.

## Verification

```bash
pnpm --filter @nocobase/app-plugin-github lint
pnpm --filter @nocobase/app-plugin-github typecheck
pnpm --filter @nocobase/app-plugin-github test
pnpm --filter @nocobase/app-plugin-github build
```
