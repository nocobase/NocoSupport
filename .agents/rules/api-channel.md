# The API channel

`docs/support-api.md` describes the API as a caller sees it. This file records what the next change needs to keep.

## Identity

An external system is one row of `supportApiClients`: a name, one company, and a dedicated service account holding its one key. Keys are issued through `ScopedApiKeys` (`scopedApiKeysToken`), never written to the `apikey` table. The secret is answered once, outside `executeIdempotentMutation`, so it never lands in a stored receipt; a replay answers `secret: null`.

Service-account keys are refused by `auth.required()` with `SCOPED_KEY_FORBIDDEN`. Only `integrationRoutes` opt in with `{ scopedKeys: true }`, and its `clientsOnly` middleware then turns the session into a client and an active company. Do not pass `scopedKeys: true` to any route that does not hold the caller to its company the same way.

## What a key reaches

`companyTickets` is the one query behind every read: the key's company and `source = 'api'`. Portal, email and staff tickets stay out, because a company's contacts may not share tickets with each other. Widening this needs the same decision the portal makes with `shareTickets`.

Responses list every field by name, as the portal's do. Do not spread a row into a response.

## A customer's message

`recordCustomerMessage` in `server/support/customer-message.ts` is shared with the portal, so resuming, reopening and the SLA stay one rule. The mail channel has its own path because it decides differently about closed tickets.

## Adding a ticket source

A source appears in `TICKET_SOURCES` in `server/support/values.ts`, `server/support/assignment.ts`, `client/pages/support/tickets/types.ts` and `client/pages/support/assignment-rules/types.ts`, in `CHANNEL_ICONS` in `channel.tsx`, and in both `source` groups of the locale files. Then decide whether a reply reaches the customer on that channel: the composer's `canReply`, the timeline's `withCustomer` and its "logged reply" label, and `responds` in the entries route all ask this question.

## Deleting

A company with access that stands cannot be deleted (`COMPANY_IN_USE`); revoked rows go with it. Demo removal revokes the keys and deletes the rows of demo companies in `server/support/demo/clear.ts`.
