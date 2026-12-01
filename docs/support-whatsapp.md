# Support on WhatsApp

Customers write to your WhatsApp number and support answers from the ticket, through Meta's official Cloud API. One deployment connects one dedicated number. A number used on the WhatsApp Business app, and personal numbers, are not supported.

How this channel compares with the other chats on files and on groups or channels that change: [What each chat channel keeps in step](support-chat-capabilities.md).

## How it works

- A message from a customer opens a ticket, and they are told its number.
- Further messages continue their ticket, as messages in the portal do: they resume a paused one, and reopen a finished one within the reopen period. Past that period, a message opens a new ticket.
- A support reply on the ticket goes to their number, with Markdown turned into WhatsApp's own markup. Internal notes do not.
- A customer's files are downloaded and stored as they arrive, because Meta keeps them only briefly.

## Who a customer is

A customer appears in Settings → WhatsApp when they first write. When exactly one contact has their phone, with or without the country code, they are bound to that contact at once. Otherwise someone binds them to a company and contact there; until then their messages are kept, and they are told we will get back to them.

## The 24-hour window and templates

Meta lets a business reply freely only within 24 hours of the customer's last message. Past that, an ordinary reply fails at once, the ticket's owner is told, and the ticket says so. A message template is the only way to reach the customer then, and their answer opens the window again.

Templates are created and reviewed in Meta's dashboard. With the business account ID entered, they are read from Meta on saving, hourly (`whatsapp.templateSyncMinutes`) and on request, and listed in Settings → WhatsApp. Each read is a `templates` run of the connection; a scheduled read is skipped while the connection is turned off. Above a ticket's reply box, beside until when a reply reaches the customer, Send a template offers those that can be used; the variables are filled in there, and what the customer will read joins the timeline like any reply.

Only some templates can be sent from a ticket:

- **Approved utility templates only.** Marketing templates need an opt-in this application does not keep, and are not support's to send; authentication templates carry a passcode.
- **Body variables only.** Meta's documentation gives the sending format for body variables, so templates with media headers, header variables or button variables are listed with the reason and not offered.

A template that Meta paused since the last sync fails when sent, and tells the owner like any other failed reply.

## Setting it up

1. In Meta's developer dashboard, prepare a business account, an app and a dedicated number. Use an app of its own: a Meta app has one callback address, so it cannot be shared with NocoCRM.
2. Create a system user's permanent access token with `business_management`, `whatsapp_business_management` and `whatsapp_business_messaging`.
3. In Settings → WhatsApp (`/settings/whatsapp`), enter the phone number ID, the WhatsApp business account ID for templates, the access token and the app secret. The number and token are checked with Meta before saving; the app secret is proved only by the first delivery it signs. All are encrypted with the application's master keys (`secrets`), which must be configured.
4. Copy the callback URL and verify token shown there into the app's webhook settings, and subscribe to the `messages` field. The application needs a public HTTPS address for this; it cannot be reached on localhost. The callback URL is `/webhooks/whatsapp` under the application's address, as it was before WhatsApp became a connection, so a number set up earlier keeps working without a change in Meta's dashboard.
5. Move the app to Live mode, or Meta delivers nothing from real customers.

## What to expect

- **Cost.** Meta charges for messages directly. The acknowledgement of a new ticket and the note while a customer waits for a binding each count as a message, and so does a template.
- **Attachments on replies.** Within the existing reply window, replies send PNG/JPEG images up to 5 MB as images and other attachments as documents, up to 100 MB per file and subject to Meta's supported types. Oversized or refused files are reported by count. Confirmed text and attachment sends are checkpointed in the existing delivery payload, so a later attachment failure resumes without sending them again. A lost API response can still leave delivery uncertain. This uses the existing messaging permission; no extra webhook subscription is needed.
- **Customers with only a username.** A customer whose number Meta does not share cannot be replied to yet.
- **A changed number.** It appears as a new customer, to be bound again.
- **Automatic replies.** What the bot says by itself is set under Automatic replies on this page: a new ticket's confirmation, which can be turned off, what someone not yet recognised is told, and the note under a reply whose attachments did not go. Each is kept in twelve languages, as a mailbox's acknowledgement is, and the customer gets the one in their language: the ticket's, else the agents' reading of it while translating is on, else the script it is plainly written in; English when none of these says. A file sent alone shows on the ticket as just that file, and one the upload policy refuses is listed under the message with why. Each reply is marked with how its send went, the customer seeing it from your business account.
- **The connection.** The number is a connection of `@nocobase/app-plugin-whatsapp`: it also shows on System settings › Connections › All connections, with its test and its recent runs, and its secrets are sealed there. Meta's deliveries go into the connection's webhook inbox and are handled from it a few seconds later; one that cannot be handled is retried from the inbox. After an upgrade, secrets saved before are moved into the connection when the application first starts with its master keys.
- **Failures.** A message that cannot be handled, a file that cannot be downloaded among them, is retried over about an hour and a half, then shows in settings with a way to try again. A reply that fails tells the ticket's owner and can be sent again from the ticket.

## Where the code came from

The layer that speaks to Meta, now `packages/app-plugin-whatsapp/server/cloud-api.ts`, comes from NocoCRM (Apache-2.0). It lives in the `@nocobase/app-plugin-whatsapp` plugin, which NocoCRM can share.

## Configuration

The `whatsapp` section (`server/config/whatsapp.ts`, from the plugin): `graphBase`, another Graph API address for tests, and `templateSyncMinutes`, how often templates are read (60; 0 turns the scheduled read off). It replaces the `supportWhatsapp` section.
