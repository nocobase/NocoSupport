# Support in Slack

Customers open and follow tickets from a Slack channel, Slack Connect channels shared with them included, and support answers from the ticket. One deployment connects one Slack app, installed in your own workspace.

How this channel compares with the other chats on files and on groups or channels that change: [What each chat channel keeps in step](support-chat-capabilities.md).

## How it works

- Someone in a bound channel mentions the bot: that opens a ticket, and the bot answers in the thread with its number.
- Whatever is written in that thread joins the ticket as a customer message, under the same rules as the portal: it resumes a paused ticket and reopens a finished one, however long ago it finished: a thread cannot be closed, so what is written there is always heard. A ticket merged into another goes on there.
- A support reply on the ticket goes back into the thread, in Markdown. Internal notes do not.
- Other conversation in the channel is dropped on arrival and never stored.

## Setting it up

The settings page (Settings → Slack, `/settings/slack`) walks through these steps, with the manifest to copy.

1. At api.slack.com/apps, choose Create an App, then Paste a manifest under From scratch, clear the sample in the box, paste the whole manifest the settings page shows, then pick your workspace (it cannot be changed later), check under Review your app that it can do 9 things and respond to 11, and create it (`SLACK_MANIFEST` in `client/pages/support/setup-guides.ts`). It turns on Socket Mode, gives the bot `app_mentions:read`, `chat:write`, `channels:read`, `groups:read`, `users:read`, `channels:history`, `groups:history`, `files:read` and `files:write`, and subscribes it to `app_mention`, `message.channels` and `message.groups`, and to the channel events `channel_left`, `channel_archive`, `channel_deleted` and `channel_rename` with their private-channel `group_` twins. The history scopes and the message events let a customer reply in a ticket's thread without mentioning the bot: without them Slack sends only mentions. They let the app receive every message in its channels; this application stores only those belonging to a ticket.
2. Under Basic Information → App-Level Tokens, generate a token with `connections:write`. A manifest cannot make this token.
3. Under Install App, install the app to your workspace; the Bot User OAuth Token is the bot token.
4. In Settings → Slack, enter the bot token and the app-level token. They are checked with Slack before saving and encrypted with the application's master keys (`secrets`), which must be configured.

Then invite the bot to a channel. The channel appears under Service > Channels > Slack as soon as the bot joins, as a Feishu group does when the bot is added, or else when it is first mentioned; bind it to a company there, and optionally a default contact for anyone the channel cannot name. Messages from before the binding are kept and picked up then. Nothing is said in the group while it waits; whoever may bind it (the channel's settings `update`, and the administrators) gets one inbox notice for it. A new ticket's confirmation in the group shows under the ticket's creation on its timeline, and a failed one is sent again from beside it.

A self-hosted deployment needs no public address for this. Slack does not allow Socket Mode apps in its Marketplace, which this does not need.

## What to expect

- **Slack Connect.** The app only has to be installed in your workspace to hear from people in a channel you share. Whether a channel is shared is read from Slack when the channel first appears, and it becomes shared once someone from another workspace joins or writes there, as when the customer is invited after the channel was bound.
- **Contacts.** A ticket goes under whoever asked. The first time someone writes, they are found by name among the bound company's employed contacts; with no single match, a contact is made for them under that name, and the channel's id for them is remembered (`supportImPeople`), so their later tickets go under the same contact. Only someone the channel cannot name falls back to the group's default contact, which is optional, or, without one, to a contact made under a placeholder. A contact's page shows every group channel that is on: who they are there, let go to make the next message match again, or someone who wrote in the company's groups matched to them by hand. What opens a ticket is unsigned, being its contact's own words; what is written in its thread is signed with the writer's name.
- **Colleagues in a shared channel.** Someone from your own workspace writing in a ticket's thread is recorded as a support reply signed with their name, not as the customer: the customer read it, so it meets the response timers as any reply does, and it is not posted to the thread again. In a channel that is not shared everyone counts as the customer, which also makes it a simple place to try this out.
- **Attachments.** Files cross both ways. A customer's files are downloaded with the bot token (`files:read`) and kept on the ticket, held to the upload policy; one that could not be kept is noted in the message and listed with why, and stays in the channel. A reply's files, images written into its words included, are uploaded into the thread after its words (`files:write`); any Slack refuses are mentioned by count. An app made from an older manifest needs the two scopes added and the app reinstalled.
- **Long replies.** Slack takes 12,000 characters of Markdown; a longer reply is cut there.
- **Automatic replies.** What the bot says by itself is set under Automatic replies on this page: a new ticket's confirmation, which can be turned off, and the note under a reply whose attachments did not go. Each is kept in twelve languages, as a mailbox's acknowledgement is, and the customer gets the one in their language: the ticket's, else the agents' reading of it while translating is on, else the script it is plainly written in; English when none of these says. What the channel itself writes onto a ticket, such as "(sent a file)", is in the team's working language.
- **Channels that change.** The bot removed from a channel, or the channel archived or deleted, takes it off the list as removing it by hand does: its tickets and their timelines stay, and replies on them stay on the ticket. The bot added again, it comes back unbound. A renamed channel shows its new name. An app made from an older manifest gets these by replacing its manifest under App Manifest with the one the settings page shows.
- **Failures.** A message that cannot be handled is retried over about an hour and a half, then shows under Service > Channels > Slack with a way to try again. A reply that cannot be sent is retried the same way, then tells the ticket's owner and can be sent again from the ticket. Slack has no way to mark a send as a repeat, so if its answer is lost a reply can appear twice.
- **Several processes.** Each opens a connection and Slack delivers each event to one of them; a repeated event is dropped by its channel and timestamp. `SUPPORT_SLACK_SOCKET_MODE=false` keeps a process off the connection.
