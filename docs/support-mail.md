# Support mail integration

The application uses the installed Mail beta.21 public `mailServiceToken` facade. Mail owns accounts, credentials, provider synchronization, submission snapshots and sending workers. No Mail implementation, internal tables, dependency version or service notification contract is changed.

The application includes permission-controlled mailbox settings, bilingual acknowledgement templates, a pending-mail inbox with contact creation, ticket delivery status/retry, merging, and email source display/filtering. Real Gmail, Microsoft 365 and IMAP/SMTP connections and delivery have not been tested.

## Administration and authorization

- Create an explicit service account through User administration or the protected mailbox setup action. Mailbox connection, OAuth and all reads/sends run as that configured service identity; ordinary personal accounts are rejected.
- `support.mailboxes` has `read`, `update`, `connect`; supervisors receive these new settings grants. `support.pendingMail` has `read`, `claim`, `ignore`; agents and supervisors receive them. `support.mailOperations` has `retry`, `merge`; agents and supervisors receive them.
- Assign these business roles to explicit users. The inherited member role and global assignments are unchanged. Page access is declared independently from operation grants.
- Every endpoint authenticates and authorizes its own path. Ticket mail requires ticket view/handling scope; merge requires handling scope on both records. Mailbox settings are global administrative operations, and pending mail is a shared agent inbox.
- Account/service ownership is fixed after configuration. Disabling remains possible when a native account or service user is unavailable. Re-enabling starts a fresh date boundary and skips the disabled interval.

## Mail servers

Administrators who may connect mailboxes set up IMAP/SMTP servers under Support mailboxes → Mail servers, or from the connect card while adding a mailbox. Common services (Gmail, QQ Mail, NetEase 163, Feishu Mail, Tencent Exmail) fill the form; any other server is entered by hand, including one on a private network, since only those trusted with this permission reach it. Only Gmail's values have been tried against the real service. Microsoft 365 is not offered: it accepts only OAuth.

Mail reads providers from `mail.providers` each time it needs one, so `SupportMailServers` merges the `supportMailServers` table into the configuration defaults through the public `mergeDefaults`, with no change to Mail and no restart. A provider of the same name in `config.yml` wins. Merging cannot remove a key, so a deleted server stays disabled until the process restarts. Another process picks up a change within 60 seconds, or sooner when someone opens the connect list. `key` is the provider name each connected account stores, derived from the IMAP host once and never changed. A server with a connected account cannot be deleted. Changing one applies to its connected accounts.

OAuth clients for Gmail and Microsoft 365 still live in `config.yml`. A provider nobody configured is left out of the connect list.

## HTTP handoff

All paths below are relative to the application API base. Mutations require `Idempotency-Key`; success uses `{ data }`. The application OpenAPI document includes request/response schemas.

| Endpoint                                                                    | Purpose                                                                                                            |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `GET /supportMailboxes`                                                     | Configuration, enabled date, public page cursor and sync error                                                     |
| `GET /supportMailboxes/defaults`                                            | Enabled service and tag choices (requires configuration permission)                                                |
| `GET /supportMailboxes/serviceUsers`, `POST /supportMailboxes/serviceUsers` | Search or create dedicated service accounts (requires connection permission; creates no role assignment)           |
| `GET /supportMailboxes/accounts?serviceUserId=...`                          | Public providers, accounts and sending identities belonging to a service user                                      |
| `GET /supportMailServers`, `POST /supportMailServers`                       | List or set up IMAP/SMTP servers (requires connection permission)                                                  |
| `PUT /supportMailServers/:id`, `DELETE /supportMailServers/:id`             | Change a server, or remove one no account is connected through                                                     |
| `POST /supportMailboxes/connect`                                            | Native password connection under the service identity; password is never stored by the application                 |
| `POST /supportMailboxes/authorize`                                          | Native OAuth flow under the service identity                                                                       |
| `POST /supportMailboxes`, `PUT /supportMailboxes/:id`                       | Save configuration, defaults, localized acknowledgement templates and enable/disable                               |
| `GET /pendingMail?page=1&pageSize=20`                                       | Paged summaries of unknown/ambiguous senders, unresolved threads, closed tickets and retryable processing failures |
| `GET /pendingMail/:id`                                                      | Full retained message snapshot and processing reason                                                               |
| `POST /pendingMail/:id/claim`                                               | Use an existing contact, or create one with company/name; address must match the sender                            |
| `POST /pendingMail/:id/retry`                                               | Retry this failed message independently of the current page cursor                                                 |
| `POST /pendingMail/:id/ignore`                                              | Retain a deduplication tombstone                                                                                   |
| `GET /tickets/:ticketId/mail`                                               | Native delivery outcome, retry eligibility, contact followers and merge destination                                |
| `POST /tickets/:ticketId/mail/:deliveryId/retry`                            | Retry an eligible native submission or recover the same stable-key compose after a lost response                   |
| `POST /tickets/:ticketId/merge`                                             | Merge into `targetId`, requiring the same company and contact                                                      |

Use the existing ticket entries API for public replies and notes. Only replies create a Mail submission. Pending snapshots contain untrusted sender content: display it as plain text, and never inject message HTML into the page. The pending drawer displays plain text and translated reason codes. Route overlays retain drafts on failures and block closing while a mutation is pending. Configuration and claim/merge forms retain the same operation key when the outcome is unknown. Native detail/attachment reads run before business transactions; File Repository writes join the transaction, avoiding cross-connection native reads while SQLite holds its write transaction. Persisted configuration is authoritative when updating the native sending identity: receipt replays do not apply stale request values.

## Consumption, progress and limits

One scheduled job runs every 60 seconds. Each enabled mailbox requests native incremental synchronization, then reads one public `listMessages` page of at most 100 records and obtains full details for unprocessed/retryable records through `getMessage`. Jobs use the application's configured backend; multiple processes need its shared backend. No separate distributed lock or provider worker is introduced.

The opaque public cursor is persisted only after page processing. A failed individual message leaves an independently retryable record while its page continues; a failed page read retains the cursor; replay is safe through a unique `(mailboxId, dedupKey)` constraint. The key hashes a normalized Message-ID, falling back to provider message ID. Ticket deletion preserves deduplication tombstones. Process-local concurrent polls join the same promise.

The enabled date is checked against public `receivedAt`, falling back to `sentAt`; pre-enable and undated messages are excluded. The public list is newest first. After reaching the boundary/end, the next poll restarts at the newest page, revisiting eligible late-synced messages and incomplete bodies. It never imports pre-enable history. Existing pending records with unresolved thread references are reconsidered on a later scan, allowing their original message to arrive first.

Known beta.21 limits:

- This is browser-style keyset pagination, not a committed change stream. A message inserted ahead of an in-progress cursor waits for the next scan. A backlog larger than 100 requires multiple sweeps; scan latency grows with post-enable volume. Each sweep is bounded, but completed eligible ranges are replayed to discover late arrivals.
- Provider dates do not prove local arrival time. Late synchronization carrying a pre-enable date is excluded, and a message removed from Mail before the application reads it cannot be recovered here. Missing or reordered provider dates can change scan coverage.
- Native synchronization is asynchronous. A synchronization requested during a poll may become visible only in a later poll.
- `deferred`/`failed` content remains visible as retryable mail without creating a partial ticket. The application does not invoke the larger manual body download automatically; later scans or a claim read freshly completed public content. A permanently incomplete body needs native Mail content recovery or an explicit ignore decision.
- Raw `Auto-Submitted`, `Precedence`, Return-Path and delivery-report MIME headers are unavailable. Filtering uses self-addresses, mailer-daemon/postmaster/noreply senders, and common English/Chinese bounce/automatic-reply subjects. This can miss unusual automatic messages or suppress legitimate matching messages.
- Microsoft beta.21 normalization may omit inbound thread headers. Subject ticket numbers remain the fallback; an unrecognized/conflicting/unauthorized thread stays pending. Subjects alone never grant access: the sender must be the ticket contact or a known follower and the mailbox must belong to the thread.

## Ticket behavior

- Known employed contacts on active companies create `source=email` tickets; unknown/ambiguous/inactive senders remain pending. Mailbox service/priority/tags provide defaults; assignment and SLA reuse the existing ticket domain.
- Replies append one customer entry. Paused tickets resume; completed tickets reopen only within the existing configured window. Closed or expired-window tickets retain the message in pending mail for a person rather than silently discarding it.
- HTML-only bodies are converted to plain text with `html-to-text`; the complete visible body is retained instead of a short provider preview. Inbound attachments use the existing File Repository, upload limits and access rules; reply attachments use native Mail uploads.
- Known Cc contacts become external followers and receive later public replies, excluding support addresses and duplicate recipients.
- Acknowledgements are optional and use the configured English or Chinese template. Subjects use `[#number] original subject`, consistent with the current ticket formatter. The configured native sending identity supplies the mailbox display name; staff names are not substituted.
- `inReplyToMessageId` delegates thread header construction and Message-ID generation to Mail/providers. Synced sent copies map provider Message-IDs back to the ticket. Provider-specific emitted MIME and actual recipient receipt remain unverified.
- Failed sends remain attached to the ticket. Native `failed/canRetry` controls retries. Accepted and unknown outcomes are never sent again as new messages; SMTP partial acceptance retains rejected-recipient details. Lost responses reuse the same persisted compose and idempotency key.
- Reply capability follows the actual email-thread association, independently of the original ticket source. Merging email into a manual ticket preserves `source=manual` while enabling email replies on that destination. Notes remain private and do not finish email response SLA timers.
- Disabling a mailbox skips native sending-identity synchronization, so an unavailable native identity cannot turn a committed disable into an API failure.
- Merge moves entries (retaining file ownership), direct attachments, followers, participants, tags, Mail associations and delivery records. The source is closed with `mergedIntoId` and audit entries. Later replies resolve to the canonical ticket; public replies on the source are refused. Deleting a merge destination is refused while a source points to it.

## Storage, demo data and cost

The self-contained migration adds mailbox configuration, message processing, ticket threads, contact followers and delivery associations, plus the ticket merge destination. Its explicit down migration removes them in dependency order. The permission seed adds grants to existing business roles without assigning users. Demo tickets include the email source without sending real mail. Every new table is listed in `DEMO_COLLECTIONS` and deletion covers ticket/contact/mailbox dependants.

At rest, the application poll executes one enabled-mailbox query globally, then one unsubmitted-delivery query per mailbox, plus native `startSync`/`listMessages` work. Nonempty pages add one batched deduplication read, at most 100 public detail calls and only new/retryable business writes. A changed cursor is one write per completed page; idle empty sweeps make no application writes and take no transaction/lock. Native Mail may write its own sync work. New messages add contact/thread lookups, one deduplication record and a ticket transaction; attachment work scales with actual attachments. An unmatched self-sent copy can additionally scan up to ten native submission-history pages, each with 100 entries. A page of 100 such copies can therefore make up to 1,000 history calls plus their native database reads and per-copy association lookups. This cost is unchanged; per-account caching/batching is a follow-up. Ticket mail detail reads at most 100 application deliveries and up to ten native submission-history pages per mailbox. These caps can leave older delivery statuses temporarily unavailable; the UI displays that state and cannot infer retry eligibility. Ticket detail adds one indexed thread-existence read, and a note checks thread existence inside its existing transaction before deciding whether it counts as a customer response. These reads add no writes or locks. Opening or refreshing a ticket reads its mail panel once; only pending/submitting results trigger another read every ten seconds while the panel is mounted.

Verification covers real isolated application databases, migrations up/down, real authentication/permissions and mock Mail facade responses. The demo test separates initial import/removal from reimport/account reuse to keep each scenario within the normal test timeout. Provider connectivity, emitted MIME, OAuth callbacks against external providers, real mailbox delivery and production PostgreSQL remain unverified.
