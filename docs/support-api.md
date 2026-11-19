# Support API

A customer's own system can create tickets, write as the customer and read the support replies. The API is for one company at a time and carries no staff capabilities. The running application documents every field at `<APP_BASE_PATH>/api/swagger`; this page explains how the pieces fit together.

## Getting a key

An administrator or supervisor opens Settings → API access (`/settings/api-access`), names the system and chooses its company. The key is shown once; only its first characters and when it was last used stay visible afterwards. The list also shows the latest request of each access that was refused, with when, what it tried and why, so a system that calls and fails is noticed on this side too; the reason and the field are kept, never what was sent. Regenerate replaces the value at once; Revoke ends the access for good, and the tickets stay. Revoked access stays in the list as a record until it is deleted from its menu, which takes its delivery log with it. The page's "How to use it" guide gives the address, the headers and an example request to copy for the customer's developers.

Each access owns a dedicated service account. The Authentication plugin refuses a service account's key on every route that does not opt in with `auth.required({ scopedKeys: true })`, and only the `/integration/*` routes do, so a key cannot reach staff routes, API key management or another account. `support.apiClients` (`read`, `update`) governs the settings page; supervisors receive it through a seed, and agents do not.

## Calling it

Send the key in the `x-api-key` header. Every write also needs an `Idempotency-Key`: a millisecond timestamp, a dot and a UUID, such as `1793888912000.3f2b8f0e-5d1c-4a57-9a3e-7c1d2e4f6a80`. Repeating a request with the same key within 24 hours answers the first result, so a caller that lost the response retries with the same key.

| Endpoint                                     | Purpose                                                                                 |
| -------------------------------------------- | --------------------------------------------------------------------------------------- |
| `POST /api/integration/tickets`              | Create a ticket for `contactId` or `contactEmail`, optionally `externalId` and `impact` |
| `GET /api/integration/tickets`               | List, filtered by `updatedAfter` or `externalId`, oldest change first                   |
| `GET /api/integration/tickets/:id`           | Read one ticket                                                                         |
| `GET /api/integration/tickets/:id/messages`  | The conversation, oldest first; `afterId` gives only what is new                        |
| `POST /api/integration/tickets/:id/messages` | Write as the ticket's contact                                                           |
| `POST /api/integration/files`                | Upload a file to send with a ticket or a message                                        |
| `GET /api/integration/files/:id`             | Download a file of a ticket or of its conversation                                      |

## Rules

- A key reaches only its company's tickets whose source is `api`. Tickets from the portal, email or staff are not visible through it, and a ticket that is not reachable answers 404 whether or not it exists.
- The contact must work at the company. Name them by `contactId`, or by `contactEmail`. An address the company has no contact for yet is refused with `CONTACT_NOT_FOUND`, unless `contactName` comes with it: then the contact is created in the key's company with that name, without access to the customer portal, and later tickets for the same address find the same person. Someone who has left the company is refused with `CONTACT_NOT_EMPLOYED` and is not created a second time; an address shared by several contacts is refused with `CONTACT_AMBIGUOUS`, so use `contactId`.
- `externalId` is unique within the company. A second ticket with it answers 409 `EXTERNAL_ID_TAKEN`, and `error.metadata.ticketId` names the existing ticket.
- A message behaves like one from the portal: it resumes a paused ticket, reopens a finished one within the reopen period, is refused with `STATE_CHANGED` after it, and moves the SLA timers the same way. Messages are always recorded as the ticket's contact.
- `status` is what the customer is told (`inProgress`, `waitingForYou`, `resolved`, `closed`). Only customer messages and support replies are answered: internal notes, owners, SLA data and tasks never leave.
- Files go both ways with the same key; see [Files](#files).
- A caller that cannot receive webhooks polls: `updatedAfter` with the last `updatedAt` seen for tickets, and `afterId` with the last message id seen for a conversation.
- A company that is no longer active gets 403 `API_ACCESS_DENIED`. A company with access that still stands cannot be deleted; revoked access goes with the company.

## Limits

Each API access has three independent quotas. Reads include downloads. Writes share one quota across ticket creation and sending messages, including requests that replay an earlier result. Each counter resets at the start of the next minute.

| Quota                                                     | Default | Environment variable                 |
| --------------------------------------------------------- | ------: | ------------------------------------ |
| Reads per minute per access                               |     300 | `SUPPORT_API_READS_PER_MINUTE`       |
| Writes per minute per access                              |      60 | `SUPPORT_API_WRITES_PER_MINUTE`      |
| Uploads per minute per access                             |      30 | `SUPPORT_API_UPLOADS_PER_MINUTE`     |
| Unattached files per access                               |     100 | `SUPPORT_API_PENDING_UPLOADS`        |
| Total unattached size per access                          | 500 MiB | `SUPPORT_API_PENDING_UPLOAD_MB`      |
| Authentication failures per minute per connection address |      30 | `SUPPORT_API_FAILED_KEYS_PER_MINUTE` |

Use positive integers to configure these limits. Run every server process with the same values and synchronized clocks. The limits use fixed calendar minutes. Traffic split across the end of one minute and the start of the next can use both minutes' quotas in quick succession.

- **429 `RATE_LIMITED`** means the request's quota for this minute is full. Pause that request category for the number of seconds in `Retry-After`. Stagger retries to spread the load. The refused request never reached ticket, message or file processing. Retry the same write with its original `Idempotency-Key`.
- **429 `PENDING_UPLOADS_FULL`** means the access has too many unattached uploads or the new file would put it over its size quota. Attach waiting uploads to a ticket or message, or wait until they expire after 24 hours. This response has no `Retry-After`. Concurrent uploads can briefly overshoot the quota, so send uploads in small batches.
- Authentication failures count against the socket address. Behind a proxy, failures share the proxy's address quota. Requests with valid keys always proceed to their own access checks and quotas.

The **Last refused** column in API access shows the first `RATE_LIMITED` refusal per access and request category each minute.

## Example

```bash
curl -X POST "$APP/api/integration/tickets" \
  -H "x-api-key: $KEY" \
  -H "Idempotency-Key: $(($(date +%s) * 1000)).$(uuidgen | tr A-Z a-z)" \
  -H 'content-type: application/json' \
  -d '{"title":"Printer is down","description":"Third floor","contactEmail":"sam@example.com","contactName":"Sam Lee","externalId":"ERP-2001"}'
```

## Files

Upload a file first, then name it. `POST /api/integration/files` takes a `multipart/form-data` body with the file in the field `file` and answers its `id`; put that in `fileIds` of `POST /api/integration/tickets` or of `POST /api/integration/tickets/:id/messages`. A message may be files alone.

```bash
FILE=$(curl -s -X POST "$APP/api/integration/files" -H "x-api-key: $KEY" -F "file=@screenshot.png" | jq -r .data.id)
curl -X POST "$APP/api/integration/tickets/$TICKET/messages" \
  -H "x-api-key: $KEY" \
  -H "Idempotency-Key: $(($(date +%s) * 1000)).$(uuidgen | tr A-Z a-z)" \
  -H 'content-type: application/json' \
  -d "{\"content\":\"See the screenshot.\",\"fileIds\":[\"$FILE\"]}"
```

- An upload belongs to the key that made it and is sent once. One that nothing names within 24 hours is deleted; naming one that is another key's, already sent or expired is refused with `FILE_NOT_ATTACHABLE`, and nothing is written.
- The limits are the ones administrators set for attachments (Settings → Attachments): the size of a file (413 `FILE_TOO_LARGE`), the types that are blocked (`FILE_TYPE_BLOCKED`), bytes that are not what the name says (`FILE_TYPE_MISMATCH`) and how many files one ticket or message may hold (`TOO_MANY_ATTACHMENTS`). Uploading takes no `Idempotency-Key`.
- A ticket answers the files it was created with in `attachments`, and so does each message, support's replies included. Each has `id`, `filename`, `mimeType`, `size` and `url`; `GET` the `url` with the same `x-api-key` to read the bytes. They are always served as a download.
- A key reads only the files of its own company's API tickets and of their customer-visible conversation. A file of an internal note, of another company or of a ticket from another channel answers 404.

## Webhooks

An access can also be told when something changes. Configure it from the access's menu in Settings → API access: a receiving address, the events to send, and an on switch. The first save shows the signing secret once; regenerate it if it is lost.

| Event                  | Sent when                                                                       |
| ---------------------- | ------------------------------------------------------------------------------- |
| `ticket.created`       | An API ticket of the company is created                                         |
| `ticket.statusChanged` | What the customer is told about the status changes (`status.from`, `status.to`) |
| `message.created`      | A customer message or support reply is written (`message.id`, `message.kind`)   |
| `ping`                 | Someone sends a test from settings                                              |

```json
{
  "id": "2f0a2a3e-6d1f-4a58-9f0b-1f6f5d7c8a10",
  "type": "message.created",
  "occurredAt": "2026-11-06T08:00:00.000Z",
  "ticket": {
    "id": "8c77c0dd-0e8f-491d-99c2-1e16130d9277",
    "number": 1627,
    "externalId": "ERP-2001"
  },
  "message": { "id": "0mw3n53li00000vmbuxtym1", "kind": "support" }
}
```

A notice carries references, never the conversation: read the content with `GET /api/integration/tickets/:id/messages`. It also sends a message written through the API back to the access that wrote it, so a receiver filters by `message.kind` or by the ids it knows. A ticket merged into another reads `closed` and carries `mergedIntoId`.

**Verify every notice.** Recompute the HMAC-SHA256 of `<X-NocoSupport-Timestamp>.<raw body>` with the signing secret, compare it in constant time with the hex value after `v1=` in `X-NocoSupport-Signature`, and refuse an old timestamp:

```js
const expected = createHmac('sha256', secret)
  .update(`${timestamp}.${rawBody}`)
  .digest('hex');
```

`X-NocoSupport-Event` names the event and `X-NocoSupport-Delivery` repeats the notice's `id`.

**Delivery.** Answer any 2xx within 10 seconds; redirects are not followed and count as failures. A failed notice is tried again after 1, 5 and 15 minutes and then 1, 3, 6 and 12 hours, eight tries in all, and then stays failed until someone sends it again from the delivery log. Delivery is at least once and in no guaranteed order, so drop what you have seen by `id` and read the ticket for its current state. A notice for an access that was revoked, turned off or whose company is no longer active is dropped. The log keeps finished deliveries for 30 days.

**Addresses.** Only `https` addresses that resolve to public IP addresses are called; the check runs when the connection is made, so a name changed later cannot reach a private address. `SUPPORT_WEBHOOKS_ALLOW_PRIVATE_TARGETS=true` lifts this for local development only. Signing secrets are encrypted with the application's master keys (`secrets`), which must be configured, and `pnpm nocobase secrets rotate` reseals them.
