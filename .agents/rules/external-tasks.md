# External tasks

A task can follow a record on another platform. GitHub issues and pull requests are the first; the fields on `tasks` (`source`, `externalPlatform`, `externalKey`, `externalUrl`, `syncStatus`, `syncError`, `syncedAt`, `externalUpdatedAt`) leave room for others.

## Who says what

The issue says a task's title, description and status. Its owner, due time, notes and linked tickets stay here. So:

- `PATCH /tasks/:id` refuses a title or description on an external task, and the lifecycle's fire route refuses every transition (`TASK_EXTERNAL_READ_ONLY`). The only status changes are the service's own, as the system actor, so completing still runs `taskReturn` and tells the owners of the linked tickets.
- The edit page and the checkboxes on the list and the ticket card are off for an external task; `available` is empty.
- Linking replaces the task's words. What its description said moves to a note, and the old title stays in the `externalLinked` entry, so nothing is lost. Stopping keeps what the task reads then, and changes nothing on GitHub.
- The demo dataset's tasks (`supportDemoRecords`) follow a made-up repository: `reconcile` and the webhook leave them alone, so they stay as the story wrote them. Its connection, made only where there was none, is played by `DemoGithubGateway` and reads nothing (`.agents/rules/demo-data.md`).
- One issue has one task (`uq_tasks_external`). Several tickets on one issue is one task linked to those tickets.

## No page of its own

An external task has no task page: GitHub shows what it says and keeps its discussion. `taskLinkProps` (`client/pages/support/tasks/task-link.ts`) makes every title link to it (the tasks list, the task tables, a ticket's Tasks card) open the issue in a new tab. Its route (`…/:taskId`, reached from the row's menu, the ticket card's menu, a notice or an older link) is a dialog over the view instead of the page: the owner and due time, the GitHub card with its sync state and Unlink, and Open on GitHub. Pass `EXTERNAL_TASK_STATE` as the link's state so the dialog, not the page, shows while the task loads. Once unlinked the task is ours again and the same route shows its page.

## How it stays current

`server/providers/support-github/service.ts`. The webhook (`/webhooks/github`, signed with a secret made when the connection is first saved) usually brings a change, and a job reads the tasks longest unread, 20 a minute, each at most every five minutes. The webhook is optional, so a deployment GitHub cannot reach still works, minutes behind.

`externalUpdatedAt` orders what arrives: an answer older than the one a task has changes nothing, so a late delivery cannot undo a newer one. A read that changes nothing does not move `lifecycleVersion` or `updatedAt`.

## Where a failure shows

- The task's own trouble (the issue is gone, or out of the token's reach): `syncStatus: 'failed'` on the task, a danger chip on its row, and one `taskSyncFailed` notice to its owner when it first fails. Reads go on, so it recovers by itself.
- The connection's trouble (the token, the rate limit, GitHub being away): the run stops, `lastError` shows in Settings → Integrations → GitHub, and the tasks are untouched. The owner is not told, because every task would be told at once.
- Disconnecting (`DELETE /supportGithub`) deletes the connection's row: the token, the account and the webhook's secret. Settings offer no pause; `enabled` stays in the table and the API only for rows saved before, and a save turns it on. Followed tasks keep what they last read, are not told, and are read again once a new connection is saved, whose webhook has a new secret.

## What leaves the deployment

Only what a person chose to send: opening an issue sends the task's title and description, with the application's own `attachment://` links reduced to the file's name. Ticket content is never sent. Comments are not synced in either direction.

## Testing

`tests/server/support-github.test.ts` plays GitHub with a local server, so the gateway's real requests are tested. `supportGithub.apiUrl` and `supportGithub.webUrl` in `config.yml` point the application at a stand-in, or at GitHub Enterprise. It has not yet run against the real GitHub.
