# Support API

A customer's own system can create tickets, write as the customer and read the support replies. The API is for one company at a time and carries no staff capabilities. The running application documents every field at `<APP_BASE_PATH>/api/swagger`; this page explains how the pieces fit together.

## Getting a key

An administrator or supervisor opens Settings → API access (`/settings/api-access`), names the system and chooses its company. The key is shown once; only its first characters and when it was last used stay visible afterwards. Regenerate replaces the value at once; Revoke ends the access for good, and the tickets stay.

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

## Rules

- A key reaches only its company's tickets whose source is `api`. Tickets from the portal, email or staff are not visible through it, and a ticket that is not reachable answers 404 whether or not it exists.
- The contact must work at the company. An address shared by several of its contacts is refused with `CONTACT_AMBIGUOUS`; use `contactId`. Contacts are not created by the API.
- `externalId` is unique within the company. A second ticket with it answers 409 `EXTERNAL_ID_TAKEN`, and `error.metadata.ticketId` names the existing ticket.
- A message behaves like one from the portal: it resumes a paused ticket, reopens a finished one within the reopen period, is refused with `STATE_CHANGED` after it, and moves the SLA timers the same way. Messages are always recorded as the ticket's contact.
- `status` is what the customer is told (`inProgress`, `waitingForYou`, `resolved`, `closed`). Only customer messages and support replies are answered: internal notes, owners, SLA data and tasks never leave.
- Files are not transferred. A message lists the names and sizes of its attachments so a caller can tell they exist.
- Until webhooks exist, a caller polls: `updatedAfter` with the last `updatedAt` seen for tickets, and `afterId` with the last message id seen for a conversation.
- A company that is no longer active gets 403 `API_ACCESS_DENIED`. A company with access that still stands cannot be deleted; revoked access goes with the company.

## Example

```bash
curl -X POST "$APP/api/integration/tickets" \
  -H "x-api-key: $KEY" \
  -H "Idempotency-Key: $(($(date +%s) * 1000)).$(uuidgen | tr A-Z a-z)" \
  -H 'content-type: application/json' \
  -d '{"title":"Printer is down","description":"Third floor","contactEmail":"sam@example.com","externalId":"ERP-2001"}'
```
