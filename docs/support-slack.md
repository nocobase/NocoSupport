# Support in Slack

Customers open and follow tickets from a Slack channel, Slack Connect channels shared with them included, and support answers from the ticket. One deployment connects one Slack app, installed in your own workspace.

## How it works

- Someone in a bound channel mentions the bot: that opens a ticket, and the bot answers in the thread with its number.
- Whatever is written in that thread joins the ticket as a customer message, under the same rules as the portal: it resumes a paused ticket, reopens a finished one within the reopen period, and is refused with a note after it.
- A support reply on the ticket goes back into the thread, in Markdown. Internal notes do not.
- Other conversation in the channel is dropped on arrival and never stored.

## Setting it up

1. At api.slack.com, create an app and install it to your workspace.
2. Turn on Socket Mode and generate an app-level token with `connections:write`.
3. Give the bot token `app_mentions:read`, `chat:write`, `channels:read`, `groups:read` and `users:read`, and subscribe to the `app_mention` bot event.
4. So that writing in a thread needs no mention, also add `channels:history` and `groups:history`, and subscribe to `message.channels` and `message.groups`. These let the app receive every message in its channels; this application stores only those belonging to a ticket.
5. In Settings → Slack (`/settings/slack`), enter the bot token and the app-level token. They are checked with Slack before saving and encrypted with the application's master keys (`secrets`), which must be configured.

Then invite the bot to a channel and mention it. The channel appears in settings; bind it to a company and a default contact. Messages from before the binding are kept and picked up then.

A self-hosted deployment needs no public address for this. Slack does not allow Socket Mode apps in its Marketplace, which this does not need.

## What to expect

- **Slack Connect.** The app only has to be installed in your workspace to hear from people in a channel you share. Whether a channel is shared is read from Slack when the channel first appears.
- **Contacts.** Every ticket from a channel goes under its default contact. A message is signed with its sender's name.
- **Colleagues in a shared channel.** Someone from your own workspace writing in a ticket's thread is recorded as an internal note, not as the customer. In a channel that is not shared everyone counts as the customer, which also makes it a simple place to try this out.
- **Attachments.** Files do not cross in either direction. A customer's file is noted in the message; a reply's attachments are mentioned by count.
- **Long replies.** Slack takes 12,000 characters of Markdown; a longer reply is cut there.
- **Failures.** A message that cannot be handled is retried over about an hour and a half, then shows in settings with a way to try again. A reply that cannot be sent is retried the same way, then tells the ticket's owner and can be sent again from the ticket. Slack has no way to mark a send as a repeat, so if its answer is lost a reply can appear twice.
- **Several processes.** Each opens a connection and Slack delivers each event to one of them; a repeated event is dropped by its channel and timestamp. `SUPPORT_SLACK_SOCKET_MODE=false` keeps a process off the connection.
