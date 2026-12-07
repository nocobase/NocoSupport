# @nocobase/app-plugin-jira

Jira Cloud as an issue tracker: the `jira` connection platform (site, account email, API token, webhook secret, test, signed webhook, and an `issues` capability: while it is off, no new issue is opened and no delivery is kept) and the `jira` issue tracker of `@nocobase/app-plugin-issue-tracking` (work items by link or `SUP-12`, projects, assignable people, new issues with their files in Attachments).

## What it provides

- Server (`./server`): the connection platform and tracker, `jiraToken` (`inspect(credential)`, `gatewayFor`, `tracker`, `use(business)`), `JiraClient`, `JiraGateway`, `JiraApiError`, the link helpers and the ADF conversion. No HTTP routes and no tables: deliveries go to `POST /api/connections/{id}/webhook`.
- Client (`./client`): the Jira form on System settings › Integrations › Connections.
- The Skill `skills/nocobase-app-plugin-jira`.

See the Contract section of `AGENTS.md` for the design.

## Verification

```bash
pnpm --filter @nocobase/app-plugin-jira lint
pnpm --filter @nocobase/app-plugin-jira typecheck
pnpm --filter @nocobase/app-plugin-jira test
pnpm --filter @nocobase/app-plugin-jira build
```
