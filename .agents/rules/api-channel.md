# The API channel

`docs/support-api.md` describes the API as a caller sees it. This file records what the next change needs to keep.

## Identity

An external system is one row of `supportApiClients`: a name, one company, and a dedicated service account holding its one key. Keys are issued through `ScopedApiKeys` (`scopedApiKeysToken`), never written to the `apikey` table. The secret is answered once, outside `executeIdempotentMutation`, so it never lands in a stored receipt; a replay answers `secret: null`.

Service-account keys are refused by `auth.required()` with `SCOPED_KEY_FORBIDDEN`. Only `integrationRoutes` opt in with `{ scopedKeys: true }`, and its `clientsOnly` middleware then turns the session into a client and an active company. Do not pass `scopedKeys: true` to any route that does not hold the caller to its company the same way.

## Contacts and refusals

`contactOf` in `integration.ts` finds whom a new ticket is for and, given `contactName` with an address the company has no contact for, creates them: in the key's company only, with `portalAccess: false`, under the company's owner, as the mail channel's `newContact` does. Keep it from creating anything when the address matches someone who left (`CONTACT_NOT_EMPLOYED`) or several people, and from taking a company other than the caller's.

`clientsOnly` keeps what the API refused of an access in `supportApiRefusals` (`noteRefusal`): the status, the reason, the first field and which of four operations it was, the newest `REFUSALS_KEPT` per access. It reads them off the response after `next()`, so a new route under `clientsOnly` is covered without doing anything. Never store what was sent. A `GET` answering 404 is left out. The list in settings shows the latest (`lastRefusal`), and a reason gets its words in the `apiClients.refusal.reasons` locale group, falling back to the code.

## Rate limits and unattached uploads

`clientsOnly` applies the shared database counter before validation, body parsing and idempotent execution. Add new integration routes under this middleware and map their operation to the read, write or upload quota. Authentication failures use their own window by socket address, without relying on forwarded headers. Valid keys proceed to the access checks even after the connection address reaches its failure quota.

`supportApiRateWindows` is short-lived operational state. The first request creating a bucket removes windows older than five minutes. The table has no foreign key to the API access or demo records and needs no cascade when those records are removed. A conditional update deduplicates the `RATE_LIMITED` refusal per access, category and minute. The usual refusal path keeps `PENDING_UPLOADS_FULL`, bounded by the upload rate.

The upload quota counts the service account's live, unattached uploads using the same 24-hour cutoff as `attachFiles`. Attachments and expired uploads free quota. An upload checks the aggregate once before parsing and uses the actual file size before writing. Parallel uploads that see the same remaining quota can go past it by the files already in flight.

## What a key reaches

`companyTickets` is the one query behind every read: the key's company and `source = 'api'`. Portal, email and staff tickets stay out, because a company's contacts may not share tickets with each other. Widening this needs the same decision the portal makes with `shareTickets`.

Responses list every field by name, as the portal's do. Do not spread a row into a response.

Files go through the same three routes of `integration.ts`, with the same key. An upload is stored as the service account's own unattached upload and attached by `attachFiles`, as a person's is, so the 24-hour expiry, the upload policy and `maxFiles` are one rule; a message's files are the service account's while its author is the contact, which is what `filesUploadedById` on `appendEntry` and `recordCustomerMessage` is for. `reachesFile` decides a download: the key's own waiting upload, a file of a ticket in `companyTickets`, or one of a customer-visible `customerMessage` or `reply` on such a ticket. Keep it that narrow: a note's file must answer 404, and so must anything of a ticket that did not come through the API.

## A customer's message

`recordCustomerMessage` in `server/support/customer-message.ts` is shared with the portal, so resuming, reopening and the SLA stay one rule. The mail channel has its own path because it decides differently about closed tickets.

## Adding a ticket source

A source appears in `TICKET_SOURCES` in `server/support/values.ts`, `server/support/assignment.ts`, `client/pages/support/tickets/types.ts` and `client/pages/support/assignment-rules/types.ts`, in `CHANNEL_ICONS` in `channel.tsx`, and in both `source` groups of the locale files. Then decide whether a reply reaches the customer on that channel (`api`, `feishu`, `slack` and `whatsapp` always do): the composer's `canReply`, the timeline's `withCustomer` and its "logged reply" label, and `responds` in the entries route all ask this question.

A source with something to set up also gets a card in the Ticket channels group of the Connections page (`ChannelsSection` in `client/pages/support/channels/index.tsx`, with its read permission in `client/pages/support/connections/access.ts`), and its page goes under the `supportConnections` route group, keeping its own address and permission.

## Webhooks

`emitTicketWebhooks` in `server/support/webhook-events.ts` writes the owed notices in the transaction of the change. It is called from the two places a ticket's timeline is written: `appendEntry` and the lifecycle provider's `timeline.activity`. A new way of writing a ticket's timeline must call it too. `SupportWebhookService` drains them on a five-second schedule; claims are conditional updates, so several processes can run it.

Notices carry references and the customer's status words, never content: keep it that way, so a revoked key stops the content too and the log holds no customer text. A new event belongs in `WEBHOOK_EVENTS` on the server and in `client/pages/support/api-clients/types.ts`, with its name in `EVENT_NAMES` in `webhook.tsx`.

Every outbound request goes through `SupportWebhookService.send`, which applies `targetProblem` and `guardedLookup`. Do not call a configured URL any other way: this is what keeps a webhook from reaching what only the server can reach. `allowPrivateTargets` is for development and tests.

## Group channels: Feishu, Slack, WhatsApp, Discord, Teams and WeChat

`docs/support-feishu.md`, `docs/support-slack.md`, `docs/support-whatsapp.md`, `docs/support-discord.md`, `docs/support-teams.md` and `docs/support-wechat.md` describe the channels as an administrator sees them. `ImChannelService` in `server/providers/support-im/service.ts` is the flow they share, over the `supportIm*` tables, whose rows name their `provider`: storing, opening a ticket, continuing its thread, refusing on a finished ticket, delivering with retries and telling the owner. A subclass says only what is particular: its connection, what an event looks like, how to send, and what the service says about a group and a person. Another channel should be another subclass, a `provider` value and an `imGroupRoutes` mount, not another copy.

`receive` runs inside the service's acknowledgement window, so it only stores; `drain` does the work. It stores nothing that does not concern a ticket, and the scopes for reading all group messages depend on that staying true.

Everything asked of a service goes through its gateway. Keep `FeishuGateway`'s per-instance token cache: the SDK's default is process-wide and keyed by app id, so a wrong secret for a known app id would pass the check on save. Keep `SlackGateway` from retrying inside a call, so one rate limit does not hold up a whole run; the service retries on its own schedule. Slack has no idempotency key, so a retry after a lost answer can repeat a reply. A support reply queues through `queueImReply` in the entries route, in the reply's transaction. Its files go with it only to a channel in `FILE_LIMITS` (`server/support/im-outbox.ts`), Feishu alone so far, as `payload.fileIds`; every other channel's reply says how many stayed behind. Feishu also keeps a group's files: `wordsOf` downloads them first, so the words can say which were not kept, and `storeImFiles` (`support-im/files.ts`, shared with the person channels) leaves out what the upload policy refuses.

WhatsApp fits the same flow with a customer's number standing as the group: `groupDetails` binds it when a contact's phone matches exactly one, `rootOf` decides which ticket a message continues when it is handled, and `fetchFiles` and `storeFiles` keep files because Meta does not. `server/providers/support-whatsapp/channel.ts` is NocoCRM's file unchanged but for its note: keep it free of anything particular to support, since it is the layer both Solutions should share as a plugin. Change it upstream too, or better, extract it.

Templates live in `support-whatsapp/templates.ts`, apart from that file. A reply with `whatsappTemplate` goes through the ordinary entries route, so the timeline and SLA treat it as any reply: the words come from the template and what the delivery sends is its `payload`. `templateObstacle` keeps out what Meta's documentation does not confirm how to send and what support should not send. Lifting either means checking the shape against Meta first, not guessing.

Discord has no tenants, so `groupDetails` marks every channel external and `fromOwnTenant` comes from the role IDs in settings. A ticket's `rootMessageId` is the id of its thread, which a thread opened on a message shares with that message, so `send` tries the thread first and opens it on Discord's unknown-channel answer. A stored `messageId` is `channel:message`, which is how `send` tells a notice answering one message from a post in a thread. Keep `allowed_mentions` empty on everything sent: a reply's words must never ping a server.

Teams calls in, at `/webhooks/teams`, and `TeamsInboundVerifier` is all that stands between that public address and the tables: keep its issuer, audience and `serviceUrl` checks. The bot's token is sent to whatever `serviceUrl` an activity names, so only a verified activity may bring one, and it must stay HTTPS outside tests. Channels only: a group chat has no threads, so `receive` drops an activity with no channel in it, and the manifest in `support-teams/app-package.ts` asks for the `team` scope alone. Microsoft closed new multi-tenant bots, so a customer in another tenant comes through a channel shared with ours, where its permission to receive every message does not extend; `receive` takes whatever arrives and so does not depend on that.

The groups of Feishu, Slack, Discord and Teams are daily work, not configuration: binding one to a company, removing it and retrying what failed happen on that channel's groups page under Service > Channels (`/channel-groups/<channel>`, `client/pages/support/channel-groups/`, one sidebar entry per channel with its mark), while each channel's settings page keeps its connection and automatic replies and links there. The sidebar shows a channel's entry only while it is connected or has a group (`GET /supportImGroups/channels`, `ChannelGroupsMenu`). Their own settings item, `support.imGroups`, admits the group routes (`groupChats: true` in `imGroupRoutes`) besides the channel's own item, so it can be given to whoever binds groups without the connection; the unbound-group notice goes to its `update` holders and opens that channel's page. A person channel's conversations (WhatsApp, WeChat) stay on its settings page under its own item. A new group channel joins `IM_GROUP_PROVIDERS` and `IM_GROUP_BASES` in `im-channel/types.ts`, `channelGroupsRoute` in `client/routes.ts`, `INTAKE_ROUTES`, and `GROUP_CHANNELS` in `server/routes/support/im-group-channels.ts`.

WhatsApp and WeChat share `PersonChannelService` in `support-im/person-channel.ts`, for a channel where a customer talks to you alone: the customer stands as the group, `rootOf` picks the ticket a message continues, and files are kept as they arrive.

WeChat customer service sits on WeCom's API and has no message in its callback, only that an account has something to fetch, so messages arrive through `sync` and a cursor per account in `supportWechatCursors`. It is called with the callback's short-lived token where there is one; the ten-minute job without one is there because WeCom says callbacks can be lost. `send` checks WeChat's rules before asking: 48 hours from the customer's last message and five messages until they write again, a long reply counting as several. A sent message can still fail later as a `msg_send_fail` event, which `handleMessage` turns into `deliveryFailed`. Do not move a session to a person (state 3): WeCom documents sending through the API only in states 0 and 1. What a receptionist writes in the WeCom client is not read.

## The web form

`docs/support-web-form.md` describes it as an administrator sees it; `server/routes/support/web-form.ts` is all of it but the ticket. It is the one place an anonymous person can write to this application. An address typed into it proves nothing, and nothing verifies email here, so keep these true: a request only waits in `supportFormRequests` until a person decides; nothing mails anyone before that, or the form becomes a way to send mail at a third party; the public answer is the same for a known address, an unknown one, a dropped one and a kept one; `match` is a hint to the person deciding and never acted on. Its limits count rows, so they hold across processes, and they are by connection address because a forwarded header can be forged. Behind a proxy all visitors share that address, so the per-address limit caps the form as a whole.

`SupportMailService.openFromForm` makes the ticket and starts its mail thread with an empty `replyMessageId`, which the customer's first answer fills in. That is the only way back to someone who filled in a form, so the form needs a mailbox to open. It has no anonymous upload path, on purpose.

## Deleting

Revoked access keeps its row as a record until someone deletes it (`DELETE /supportApiClients/:clientId/record`, refused while it stands): the row, its delivery log and its refusals go, and its service account stays, disabled, because its tickets name it as who created them. Those tickets then no longer say which system they came from (`apiClientName` is read through the row). A company with access that stands cannot be deleted (`COMPANY_IN_USE`); revoked rows go with it, their delivery logs and refusals first. Demo removal revokes the keys and deletes the rows, delivery logs and refusals of demo companies in `server/support/demo/clear.ts`. A new table that refers to `supportApiClients` must be deleted in both places.
