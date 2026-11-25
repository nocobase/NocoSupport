# External tasks

A task can follow a record on another platform: a GitHub issue or pull request, a Linear issue, a Jira work item, a NocoBase Studio issue. The fields on `tasks` (`source`, `externalPlatform`, `externalKey`, `externalUrl`, `syncStatus`, `syncError`, `syncedAt`, `externalUpdatedAt`) are the same for all of them.

## One structure, a platform each

- `ExternalTaskService` (`server/providers/support-external/service.ts`) holds what every platform shares: following, opening, unlinking, reading again on the schedule, a failing read, the demo's connection and the containers a token offers. A platform gives it a gateway (`ExternalGateway`: who the token is, its containers, an issue, a new issue), how its links read (`parseRef`, `labelOf`, `validContainer`), its webhook (`accept`) and its config (`platform`, its one-row connection table, its secret purpose, its not-found code, its demo placeholder). GitHub (`support-github/`), Linear (`support-linear/`), Jira (`support-jira/`) and NocoBase Studio (`support-studio/`) are the four.
- The task routes take every platform's service (`trackers` in `server/routes/support/index.ts`). A pasted link goes to the platform the person chose (`externalPlatform` on `POST /tasks`), since `ENG-123` is Linear's and Jira's alike; unnamed, to the first connected platform that reads it. A new issue goes to the platform named with its container, GitHub unless said. Refusals carry each platform's codes (`GITHUB_NOT_FOUND`, `LINEAR_REFUSED`…).
- A key is what stays when the issue moves: GitHub's `owner/repo#12` in lower case (a moved issue is followed on the next read), Linear's, Jira's and Studio's issue id; the label people read comes from the stored address.
- A new issue's files: only where the platform takes them (`supportsFiles`). Linear's go to its storage first and the description links them; Jira's go to the issue's Attachments once it exists (`newIssue`), then the description is written again with links there, an image as its link. Studio's go up first (`/api/projects/attachments`) and the issue is created with their `attachmentIds`, the description linking their `contentUrl`. GitHub's API takes none, and its forms offer none.
- On the client, `client/pages/support/tasks/platform-copy.ts` lists the platforms and gives each its words (`usePlatformCopy`: GitHub's own keys, the others' under `tasks.platforms.<platform>`), and `task-source.tsx` its mark. A platform's settings page is under `client/pages/support/<platform>/`.
- NocoBase Studio: the connection is a server's address with its application path (`https://studio.example.com/main`) and an API key, sent as `x-api-key`; who the key is comes from `GET <server>/api/auth/get-session`, as Studio makes a key a session of its owner. A project is kept by its id, which the pickers show by name (`RepoField` for `studio`). A link is an issue's page under `/issues/`, `/my-issues/` or `/projects/<id>/issues/`, by its identifier (`PM-12`) or, right under the application path only, its id; a link to another server is refused. Done and cancelled are both finished. Studio sends no webhooks: its tasks stay current through the schedule and the read on opening.
- A new issue can be given to someone on its platform, who need not be anyone here and is not the task's owner: the gateway's `assignees(container)` lists them (GitHub's repository assignees by login, Linear's active team members, Jira's assignable people that are not apps, Studio's people), `GET /taskExternalAssignees?platform=&repo=` serves them cached for five minutes, and `externalAssignee` on `POST /tasks` passes one to `createIssue`. Left out, the platform decides; on Studio, the email match and the default owner still apply.
- Adding a platform: a service and gateway on `ExternalTaskService`, its connection table and permission seed, its settings routes and webhook, its place in `trackers`, `TASK_PLATFORMS`, the marks, its card in the Tasks group of the Connections page and the demo's connection and tasks.

## Who says what

The issue says a task's title, description and status. Its owner, due time, notes and linked tickets stay here. So:

- `PATCH /tasks/:id` refuses a title or description on an external task, and the lifecycle's fire route refuses every transition (`TASK_EXTERNAL_READ_ONLY`). The only status changes are the service's own, as the system actor, so completing still runs `taskReturn` and tells the owners of the linked tickets.
- The edit page and the checkboxes on the list and the ticket card are off for an external task; `available` is empty.
- A task follows an issue only from its creation (`POST /tasks` with `externalUrl` or `externalRepo`; Add task → From an integration). A task of ours never turns into one: that would replace its own words, status and page, so there is no route or button for it, and its page shows no platform section. Stopping (`DELETE /tasks/:id/externalLink`) keeps what the task reads then, and changes nothing on the platform.
- The demo dataset's tasks (`supportDemoRecords`) follow a made-up repository: `reconcile` and the webhook leave them alone, so they stay as the story wrote them. Its connection, made only where there was none, is played by `DemoGithubGateway` and reads nothing (`.agents/rules/demo-data.md`).
- One issue has one task (`uq_tasks_external`). Several tickets on one issue is one task linked to those tickets.

## No page of its own

An external task has no task page: GitHub shows what it says and keeps its discussion. Its route (`…/:taskId`) is a dialog over the view instead of the page, and every way to it opens that dialog: its title wherever it is listed (the tasks list, the task tables, a ticket's Tasks card, through `taskLinkProps` in `client/pages/support/tasks/task-link.ts`), the row's menu, the ticket card's menu, a notice or an older link. The issue itself opens from the dialog's Open on GitHub or the row's menu. The dialog holds the owner and due time, the GitHub card with its sync state and Unlink, and Open on GitHub. Pass `EXTERNAL_TASK_STATE` as the link's state so the dialog, not the page, shows while the task loads. Once unlinked the task is ours again and the same route shows its page.

## How it stays current

`server/providers/support-github/service.ts`. The webhook (`/webhooks/github`, signed with a secret made when the connection is first saved) usually brings a change, and a job reads the tasks longest unread, 20 a minute, each at most every five minutes. The webhook is optional, so a deployment GitHub cannot reach still works, minutes behind. Opening a task reads its issue again at once (`POST /tasks/:taskId/externalRefresh`, `refresh` on the shared service, skipped when read in the last 15 seconds), so a person looking at one sees what the platform says now; this holds for every platform.

`externalUpdatedAt` orders what arrives: an answer older than the one a task has changes nothing, so a late delivery cannot undo a newer one. A read that changes nothing does not move `lifecycleVersion` or `updatedAt`.

## Where a failure shows

- The task's own trouble (the issue is gone, or out of the token's reach): `syncStatus: 'failed'` on the task, a danger chip on its row, and one `taskSyncFailed` notice to its owner when it first fails. Reads go on, so it recovers by itself.
- The connection's trouble (the token, the rate limit, GitHub being away): the run stops, `lastError` shows in Settings → Connections → GitHub, and the tasks are untouched. The owner is not told, because every task would be told at once.
- Disconnecting (`DELETE /supportGithub`) deletes the connection's row: the token, the account and the webhook's secret. Settings offer no pause; `enabled` stays in the table and the API only for rows saved before, and a save turns it on. Followed tasks keep what they last read, are not told, and are read again once a new connection is saved, whose webhook has a new secret.

## What leaves the deployment

Only what a person chose to send: opening an issue sends the task's title and description, with the application's own `attachment://` links reduced to the file's name. Ticket content is never sent. Comments are not synced in either direction.

The ticket assistant may draft such an issue (`.agents/rules/agent-runs.md`, "Drafting a task or an issue"), and the draft is only words filled into the New issue dialog under the ticket: the person reads, changes and creates it, through the same `POST /tasks`, its platform, default repository or team and assignee as when they write it themselves. The draft tool refuses an issue while its title or body names the ticket's contact, their email or phone, the company, or any email address or phone number (`PERSONAL_DATA`), and adds the ticket's number when the body leaves it out. After that it is the person's text: what they type into the dialog is not checked.

## What the agents read on GitHub

The same connection serves the agents, read-only (`.agents/rules/agent-runs.md`, "Reading GitHub"). Its settings list "Repositories the agents may read" apart from the default repository: `agentRepos` on `PUT /supportGithub`, at most ten, each checked with `repository` and kept as GitHub spells it (`GITHUB_AGENT_REPO_NOT_FOUND` with `metadata.repo` otherwise); left out, the saved list stays. Saving also asks `GET /repos/{repo}/commits?per_page=1` (`readsContents`) and keeps `contents: false` where GitHub refuses it: such a repository is kept, its issues and pull requests can be read, and the page says that its releases, commits and code cannot, and that a fine-grained token needs Contents read. The flag is what the token could do when saved; a token changed without saving the list again keeps the old flags.

- Checked with a GitHub App installation token, which uses the fine-grained permission model, on 2026-11-18: code search (`/search/code`) answers; releases, commits, compare, tags and contents each say `X-Accepted-GitHub-Permissions: contents=read`; issue search needs no permission on public repositories; an issue's timeline asks for issues and pull requests read. A fine-grained personal token was not tried.
- The answers are kept in the process for ten minutes (`GITHUB_CACHE_MS`), keyed by the connection's `updatedAt`, so saving the connection asks afresh. A 429, or a 403 with no rate left, is `GITHUB_RATE_LIMITED`; a task's read failing that way shows it as `lastError`, as any connection trouble does.
- The demo connection lists `nocobase-demo/nocobase` for the agents, and `DemoGithubGateway` answers fixed history there: two issues (one fixed by a merged pull request), three releases, their commits and one file.
- Nothing about a ticket is sent to GitHub except the search words the model chose from it; those go only to the listed repositories.

## Testing

`tests/server/support-github.test.ts` plays GitHub with a local server, so the gateway's real requests are tested. `tests/server/support-github-agent.test.ts` does the same for the agents' reads, the allow-list, the permissions, the cache and the call limit. `supportGithub.apiUrl` and `supportGithub.webUrl` in `config.yml` point the application at a stand-in, or at GitHub Enterprise. It has not yet run against the real GitHub.

## Agent evidence on linked tickets

A linked task completing still uses its existing lifecycle and follow-up queue. The draft it has prepared for the customer (a `draft` run) records `taskCompleted` as its trigger, with its existing authorizer, and the ticket's AI summary/next step becomes stale on the task activity. Execution drawers read evidence on the ticket; they introduce no external API call, external write, task completion callback or retry behavior.

A ticket's investigation reads linked tasks, through its authorizer's task view policy, as their last synchronization left them (`externalPlatform`, `externalUrl`, `syncStatus`, `syncedAt`). It calls no platform: an issue whose last read failed is a source not checked (`syncFailed`), and a task that follows no issue is `noLinkedIssue`.
