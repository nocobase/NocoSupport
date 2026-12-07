---
name: nocobase-app-plugin-issue-tracking
description: Use when an App lets its business records follow issues on an issue tracker (GitHub, Linear, Jira, NocoBase Studio) through @nocobase/app-plugin-issue-tracking - following an issue from a pasted link (issueTrackingToken.read, link, follow), opening a new issue with files (prepare, create, open), unlinking, reading a link again on demand (refresh), listing a record's links (links, linksOf), offering containers and assignees, registering an IssueLinkHandler for what a change to an issue means for a record type (onChanged, onLost, onComment, frozen), reading an issue's comments as last read (comments), writing a platform plugin's IssueTracker and passing its webhook's changes to issueTrackingToken.received, or working out why links are not read (the connection's sync runs, IssueGoneError, frozen subjects). Not for a platform's credentials or webhook signatures (the platform plugin and @nocobase/app-plugin-connections), or for writing comments to a platform, which is never done.
---

# Issue tracking

`@nocobase/app-plugin-issue-tracking` keeps links between business records and issues on issue trackers, each with the issue as last read, and keeps them current: a platform's webhook brings changes, and a schedule reads every link again. Platform plugins (`@nocobase/app-plugin-github`, `-linear`, `-jira`, `-nocobase-studio`) register the trackers; the business registers a handler per record type.

## Use this Skill when

- A record (a task, a ticket) should follow an issue on GitHub, Linear, Jira or NocoBase Studio, or open one there.
- A change on the platform (title, description, closed or reopened, gone) should change the record.
- What people write on the issue afterwards should reach the record, as its comments.
- Writing a new platform plugin for another tracker.

Not for credentials, webhook signatures or a platform's protocol (the platform plugin, over `@nocobase/app-plugin-connections`), and not for writing on a platform: comments are read, never written.

## Prerequisites

- `@nocobase/app-plugin-connections` registered before it, and at least one platform plugin after it: `pnpm nocobase plugin register @nocobase/app-plugin-issue-tracking`. Its migrations create `issueLinks` and `issueComments`.
- A connection of the platform (System settings › Integrations › Connections, or `connectionsToken.create`), enabled.

## Public surfaces

Server, from `@nocobase/app-plugin-issue-tracking/server`:

- `issueTrackingToken` (`IssueTrackingService`):
  - `addTracker(tracker)` (a platform plugin's `boot()`), `tracker(platform)`, `trackers()`, `handle(handler)` (one per subject type);
  - `read({ platform, connectionId, text })`, `link(transaction, subject, { platform, connectionId, issue })`, `follow(subject, input, transaction?)`;
  - `prepare({ platform, connectionId })` → `{ tracker, create(input, transaction?) }`, `create(input, transaction?)`, `open(subject, input, transaction?)`;
  - `unlink(linkId, transaction?)` (its comments go with it), `refresh(linkId, freshMs = 15000)`, `get`, `links(subject)`, `linksOf(subjectType, subjectIds)`, `comments(linkId)` (oldest first);
  - `containers({ platform, connectionId })`, `assignees({ platform, connectionId, container })` (kept five minutes);
  - `received(connectionId, [{ key, issue?, deleted?, code?, comments?, deletedComments? }])` from a platform's webhook handler; `sync(connectionId)`, `syncAll()` (the job runs `syncAll` every minute).
- `IssueTracker<Ref>`: `platform`, `supportsFiles`, `parseRef`, `keyOf`, `refOf`, `labelOf`, `validContainer`, `read`, `containers`, `container`, `assignees`, `create`, and optionally `comments(connection, ref, since)`: the comments changed at or after `since`, oldest first, at most a hundred; a platform without it has no comments read.
- `IssueLinkHandler`: `subjectType`, `onChanged(transaction, link, issue, change)`, `onLost?(transaction, link, code)`, `onComment?(transaction, link, comment)` (once per comment written after the link was made; an edit or a deletion is not told), `frozen?(subjectIds)`.
- Errors: `IssueTrackerError` (a platform's refusal, by `code`), `IssueGoneError` (the issue is gone or out of reach: the link's trouble), `IssueTrackingError` (`PLATFORM_NOT_REGISTERED`, `CONNECTION_NOT_FOUND`, `INVALID_REF`, `INVALID_CONTAINER`, `FILES_NOT_SUPPORTED`, `ISSUE_ALREADY_LINKED`, `LINK_NOT_FOUND`).

## App workflow

1. Register the plugin and the platform plugins; create a connection per platform the business uses.
2. Register an `IssueLinkHandler` for the record type from a provider's `boot()`: bring the record to the issue in `onChanged` (it runs inside the transaction that writes the snapshot; a throw rolls both back), tell someone in `onLost`, pass a new comment on in `onComment`, and freeze demonstration records in `frozen`.
3. Following: `read` the pasted link before your own transaction, create the record, then `link` inside it; `ISSUE_ALREADY_LINKED` names the record that already follows the issue.
4. Opening: `prepare` before your transaction (the connection is read through the application's own database connection, which a SQLite transaction holds), then `create` inside it, then `link`. A body links files as `[name](attachment://<id>)`; a platform that takes files replaces those links, and the rest are reduced to their names.
5. Show what a record follows from `linksOf`; read again on demand with `refresh`.

## Failure modes

- Links not read: the connection is disabled or paused after failed runs (its runs of kind `sync` and `lastError` on the Connections page), the subject is frozen, or nothing is due (each link is read at most every five minutes, 20 a minute per connection).
- A link `failed` with `syncError` such as `GITHUB_NOT_FOUND`: the issue is gone or out of the credentials' reach; reads go on, so it recovers by itself.
- A deadlock or a timeout acquiring a database connection while opening an issue inside a transaction: call `prepare` first, outside it.

## Verification

- `issueLinks` has one row per followed issue and subject type, with `syncedAt` moving every few minutes for live links.
- A run of kind `sync` appears on the connection when links are due.
- `issueComments` gains rows as a linked issue is read; each read asks only for comments changed since the latest kept.
