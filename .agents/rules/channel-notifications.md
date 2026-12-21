# Ticket push (channel notifications)

The support business posts its events to a team's chat channel through **channel notification rules**: where a
notification goes belongs to the business, not to the connection. A connection (Connections plugin) only says how to
reach a platform; a rule names an event and a target.

## What a rule is

`channelNotificationRules` (migration `202612070010_create_support_channel_notification_rules`, with `delayMinutes`
added by `202612070030_add_support_channel_notification_sends`): `event`, `connectionId`, `channelId`, `delayMinutes`
and `enabled`. The events are `ticketCreated` (a ticket is created), `ticketSlaBreached` (an unfinished ticket's SLA
timer goes past its due time) and `ticketUnassigned` (an unfinished ticket still has no owner `delayMinutes` after it
was created; 5 to 1440, required for this event and null for the others, `UNASSIGNED_DELAY`). The target is either

- a Discord bot connection (platform `discord`) with its `notifications` capability switched on, and the `channelId` it
  posts in (a snowflake, `DISCORD_CHANNEL_ID`),
- a Feishu connection (platform `feishu`) with its `notifications` capability switched on, and the group it posts in as
  `channelId` (`oc_…`, `FEISHU_CHAT_ID`; migration `202612070040_widen_support_channel_notification_channel` widened the
  column to 64 for it),
- a Slack connection (platform `slack`) with its `notifications` capability switched on, and the channel it posts in as
  `channelId` (`C…` or `G…`, `SLACK_CHANNEL_ID`).

The Discord plugin no longer has a channel webhook platform (`discord-webhook`). A rule made through one has a null
`channelId` and a connection whose platform is no longer registered: the list shows it with a dash for its channel, and
a create or a move refuses that connection (`CONNECTION_NOT_SUPPORTED`).

The same event and target are stored once: a unique constraint on `(event, connectionId, channelId)`, and a check in the
routes for an older rule's null `channelId`, which the constraint does not compare. A duplicate answers 409
`CHANNEL_NOTIFICATION_RULE_EXISTS`. The rules of a deleted connection are removed by
`server/providers/support-channel-notifications.ts`.

Rules are managed on System settings › Business › Ticket push (the entry right
after Connections; `/settings/channel-notifications`,
`client/pages/support/channel-notifications/`) under the settings item `support.channelNotifications` (`read` lists,
`update` adds, edits, switches, deletes and sends a test). Adding (`new`) and editing (`:ruleId/edit`) are dialogs over
the list sharing `rule-form.tsx`: the event is a choice (new ticket, SLA breached, unassigned, in that order), and
unassigned asks for its minutes (60 by default); editing sends the event and the minutes only when they change. The
list shows an unassigned rule's minutes beside its event. The routes are in
`server/routes/support/channel-notifications.ts`: `/channelNotificationRules` (list, create,
`GET`/`PATCH`/`DELETE /:ruleId`, `POST /:ruleId/test`); `PATCH` takes `enabled`, `event`, `delayMinutes`, `connectionId` and `channelId`.
The resulting event and minutes are checked as on create (`DELAY_REQUIRED`, `DELAY_OUT_OF_RANGE`, `DELAY_NOT_ALLOWED`,
400): a rule that stays unassigned keeps its minutes when none are sent, one that changes event drops them. When the
event, the connection or the channel changes, the resulting target is checked exactly as create does, the duplicate
check included.
Beside them, `/channelNotificationConnections` lists the connections a rule can post through and
`/channelNotificationConnections/:connectionId/channels` a bot's postable channels, read through `discordToken` (by
server), or a Feishu bot's groups, read through `feishuToken.postableGroups`, or a Slack bot's channels, read through
`slackToken.postableChannels` (each of the last two as one entry with the connection's id and an empty server name,
which the dialog shows without a heading), so the page needs no `connections` permission. The client
names a Discord or Slack channel `#name` and a Feishu group by its name (`channelText()`), and asks for a channel or a group by
the connection's platform. The client reads that last address through `channelsPath()` only.

## Where it is sent from

A new ticket is sent from `server/support/channel-notifications.ts`. `createTicket()` calls `announceTicketCreated()`, which registers an
`afterCommit` callback that reads the enabled `ticketCreated` rules and sends one notification per rule on the
application's `discord`, `feishu` or `slack` notification channel (`server/config/notification.ts`; the Discord, Feishu
and Slack plugins register their types), chosen by `channelMessages()` from the form of `channelId`: a Feishu group's
goes to `feishu` as a card (the event's header color from `FEISHU_EVENT_COLORS`), a Slack channel's to `slack` (the
event's color from `EVENT_COLORS` as `#rrggbb`, the bar beside the message), each with a button worded
`channelNotifications.open` (`channelNotifications.test.open` for a test); every other rule goes to `discord`;
idempotency key `support.ticketCreated:<ticketId>:<ruleId>`, source `{ type: 'ticket', referenceId }`, title
`#<number> <title>`, the description's first 100 characters as content, and the ticket's absolute address
(`app.publicOrigin` plus the deployment base path; left out without a public origin). The callback starts the sends and
returns: a failure is logged and never fails or delays the ticket. `CreateTicketOptions.channelNotifications: false`
keeps a ticket from being posted; the demo dataset passes it.

SLA breaches and unassigned tickets are found by time, in `server/support/channel-notification-sweep.ts`
(`sweepChannelNotifications`), which the scheduled task "Support reminders" (target `app.support-reminders`, schedule
`support.reminders`, every five minutes, `server/providers/inbox.ts`) runs after the inbox reminders; its failure is
logged and leaves the reminders' run succeeded. Through the provider it is `supportChannelNotificationsToken.sweep(now)`,
which the tests call. It reads the enabled rules with these events and stops there when there are none. Then:

- **SLA breached**: unfinished tickets, owned or not, whose stored `slaDueAt` is due and one of whose stored timer due
  times (`firstResponseDueAt`, `nextResponseDueAt`, `resolutionDueAt`) is within the lookback; `slaView` decides which
  running timers are breached, as the inbox's `sweepReminders` does (which only looks at owned tickets). One fact per
  ticket, timer and due time (`<ticketId>:<timer>:<dueAt>`), so a recomputed due time is a new fact. The content says
  which timer is overdue and its due time (in the ticket's service hours' zone, or the server's), and the
  owner or "No owner".
- **Unassigned**: unfinished tickets without an owner created at least the rule's `delayMinutes` ago; one fact per
  ticket (`<ticketId>`), so a ticket that gets an owner and loses it again is not posted twice. The content says how
  many minutes it has waited.

Both skip facts whose moment (the due time, or creation plus the minutes) is more than 24 hours back
(`CHANNEL_SWEEP_LOOKBACK_MS`, the reminders' own lookback), so a rule added or switched on later does not post old
tickets. The demo dataset's tickets (`supportDemoRecords`) are left out of every rule but those posting to the demo's
made-up Slack channel (`DEMO_SLACK_CHANNEL_ID`), whose gateway answers locally, so importing the demo data never posts to
a channel of the installation's; a new event found by time goes through the same filter.
Each rule decides in its own transaction: it reads what it has already recorded in
`channelNotificationSends` (`ruleId`, `factKey`, unique together, and `notificationId` once sent) and records the new
facts; after the commit each is sent with idempotency key `support.<event>:<ruleId>:<factKey>`
(`channelNotificationKey`), and the notification's id is written back. A send that throws is logged and the fact stays
recorded, so it is not retried; a rule whose transaction fails is logged and the others go on. `removeRules()` removes
a rule's records with it, on `DELETE` and for the rules of a deleted connection. Changing a rule's event or target keeps
its records, so it does not post a fact again.

Every message is in the team's language: Support's working language (the `agent` setting's `workingLanguage`), matched
to a server locale by `language()` in the provider, not the application's default language, since the team reads
these. Every message also carries its event's mark (`eventMark()`): the line above the title, the event's name and whom the
ticket is for (`New ticket · Acme · Ada`, the company and contact from `whoLine()`), with the name from
`channelNotifications.events.<event>` in the server locales, and its color from
`EVENT_COLORS` (blue for a new ticket, red for an SLA breach, orange for unassigned).

The test send (`POST /channelNotificationRules/:ruleId/test`) sends a sample message for the rule's event
(`server/locales`, `channelNotifications.test.content.<event>`) and waits up to ten seconds for the delivery's outcome.
The sweep's messages are under `channelNotifications` in the same files.

The Connections page (`/settings/connections`) has a Notifications group, shown to whoever may read the push settings
(`useNotificationAccess()` in `client/pages/support/connections/access.ts`): one card per platform with how many of its
rules are on (or that they are all off, or that it has none), opening the push settings.

A connection's own page (System settings › Connections) has a Notifications card for every platform
whose form names the `notifications` purpose: `client/components/connection-notifications-tab.tsx`, registered on
`connectionTabsToken` in `client/service-provider.ts`, since neither the Connections plugin nor the notification plugin
offers one. It lists the targets the connection posted to, read from the platform (`targetsOf()`: a Feishu bot's groups
and a Slack bot's channels from its last test, a Discord bot's channels), counts each target's deliveries through
the notification log API by its `recipientKey`, retries the failed ones and links to the log; it needs the
`notification` settings item, `read` to show and `manage` to retry. A new platform adds its targets to `targetsOf()`.

## Adding an event or a platform

- **An event**: add it to `CHANNEL_NOTIFICATION_EVENTS` (server and client `types.ts`). An event the business makes
  happen gets an `announce…` function beside `announceTicketCreated`, called after the write through `afterCommit`; an
  event found by time gets its query and fact key in the sweep. Add its test text under
  `channelNotifications.test.content` and its mark's name under `channelNotifications.events` in both server locales,
  its color in `EVENT_COLORS`, and its label under `channelNotifications.events` in both client locales.
- **A platform**: its plugin registers a notification channel type and its message; configure the channel in
  `server/config/notification.ts`, add the platform to `CHANNEL_NOTIFICATION_PLATFORMS`, check its target in
  `checkTarget()`, turn a notice into its message in `channelMessages()`, list its targets in the channels route, and add
  its label under `channelNotifications.platforms` (and `choosesChannel()` on the client when a rule picks the target). Give it a card in the Notifications group of the Connections page: its entry in `PLATFORMS`
  (`client/pages/support/channel-notifications/section.tsx`, the connection platforms whose enabled rules it counts) and
  its description under `connections.notifications` in both client locales.
