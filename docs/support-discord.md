# Support in Discord

Customers open and follow tickets from a Discord channel, and support answers from the ticket. One deployment connects one bot, which can sit in any number of servers: your own, with a channel for each customer, or theirs.

How this channel compares with the other chats on files and on groups or channels that change: [What each chat channel keeps in step](support-chat-capabilities.md).

## How it works

- Someone in a bound channel mentions the bot: that opens a ticket, and the bot opens a thread on their message and answers there with its number. Mentioned inside a thread that already exists, or in a forum post, it uses that thread.
- Whatever is written in that thread joins the ticket as a customer message, under the same rules as the portal: it resumes a paused ticket and reopens a finished one, however long ago it finished: a thread cannot be closed, so what is written there is always heard. A ticket merged into another goes on there.
- A support reply on the ticket goes back into the thread. Internal notes do not.
- Other conversation in the channel is dropped on arrival and never stored.

## Setting it up

1. At discord.com/developers, create an application and add a bot. Copy its token.
2. On the application's Bot page, turn on the Message Content intent. Saving is refused without it, because the bot could not read what is written in a thread. A bot in 100 servers or more needs Discord's approval for this.
3. In Settings → Discord (`/settings/discord`), enter the token. It is checked with Discord before saving and encrypted with the application's master keys (`secrets`), which must be configured.
4. Open the invite link the page then shows, to add the bot to a server. It asks for View Channels, Send Messages, Create Public Threads, Send Messages in Threads, Read Message History and Attach Files.
5. If your colleagues and your customers share a server, enter the IDs of the roles your colleagues hold. See below.

Then mention the bot in a channel. The channel appears under Service > Channels > Discord; bind it to a company there, and optionally a default contact for anyone the channel cannot name. Messages from before the binding are kept and picked up then. Nothing is said in the group while it waits; whoever may bind it (the channel's settings `update`, and the administrators) gets one inbox notice for it. A new ticket's confirmation in the group shows under the ticket's creation on its timeline, and a failed one is sent again from beside it.

A self-hosted deployment needs no public address for this: the connection is outbound, over Discord's Gateway.

## What to expect

- **Mention the bot, not its role.** Discord also offers a role named after the bot; mentioning that role does not count as mentioning the bot.
- **Contacts.** A ticket goes under whoever asked. The first time someone writes, they are found by name among the bound company's employed contacts; with no single match, a contact is made for them under that name, and the channel's id for them is remembered (`supportImPeople`), so their later tickets go under the same contact. Only someone the channel cannot name falls back to the group's default contact, which is optional, or, without one, to a contact made under a placeholder. A contact's page shows every group channel that is on: who they are there, let go to make the next message match again, or someone who wrote in the company's groups matched to them by hand. What opens a ticket is unsigned, being its contact's own words; what is written in its thread is signed with the writer's name.
- **Colleagues.** Discord has no notion of organizations in a server, so it cannot say who is yours. Someone holding one of the roles in settings writing in a ticket's thread is recorded as a support reply signed with their name, not as the customer: the customer read it, so it meets the response timers as any reply does, and it is not posted to the thread again. With no roles set, everyone counts as the customer, which also makes it a simple place to try this out.
- **Attachments.** Incoming images and files are stored under the deployment's upload rules; refused downloads or uploads are listed with a reason. Replies upload attachments up to the integration's 10 MB per-file limit, ten files per message. Files that exceed the limit or Discord refuses are reported by count.
- **Long replies.** Discord takes 2,000 characters in a message; a longer reply goes out as several, cut at a line or a word.
- **Mentions.** A reply never pings anyone, even if it contains `@everyone`.
- **Quiet threads.** Discord archives a thread after a week without messages. Writing in it, from either side, brings it back. A thread a moderator has locked refuses replies, which then tell the ticket's owner.
- **Automatic replies.** What the bot says by itself is set under Automatic replies on this page: a new ticket's confirmation, which can be turned off, and the note under a reply whose attachments did not go. Each is kept in twelve languages, as a mailbox's acknowledgement is, and the customer gets the one in their language: the ticket's, else the agents' reading of it while translating is on, else the script it is plainly written in; English when none of these says. What the channel itself writes onto a ticket, such as "(sent a file)", is in the team's working language.
- **Failures.** A message that cannot be handled is retried over about an hour and a half, then shows under Service > Channels > Discord with a way to try again. A reply that cannot be sent is retried the same way, then tells the ticket's owner and can be sent again from the ticket; one Discord will not take because of permissions or a locked thread tells them at once. Discord drops a repeated send only within a few minutes, so a retry after a lost answer can occasionally repeat a reply.
- **Downtime.** Discord does not keep events for a bot that is away beyond a short resume. What is written while the application is down is not picked up afterwards; the customer has to write again.
- **Several processes.** Each opens a connection and each receives every event; a repeated message is dropped by its ID. `SUPPORT_DISCORD_GATEWAY=false` keeps a process off the connection.

## Channel and server changes

A channel rename updates its registered name, including its server prefix. A server rename refreshes the prefix of all its registered channels. `CHANNEL_UPDATE`, `CHANNEL_DELETE`, `GUILD_UPDATE` and `GUILD_DELETE` arrive over the existing Gateway connection with the already enabled Guilds intent; existing installations need no new scopes, invite permissions or event subscriptions. Deploy the updated application and let the bot reconnect.

Deleting a channel removes its registration. Gateway server snapshots and received messages record which server each channel belongs to in memory. Removing the bot from a server or deleting that server removes only registrations known to belong to it. A temporary server outage (`unavailable: true`) does not remove registrations, and errors from another server never trigger cleanup. If ownership is unknown (for example before a snapshot arrives after reconnect), the registration is retained for manual cleanup. A channel lost while the bot was offline may also need manual removal from Service > Channels.

Removal drops waiting messages and unsent replies, disconnects ticket threads and preserves tickets and their timelines. New replies to those tickets are refused with the group-removed reason; internal notes remain available. Reconnecting and mentioning the bot again registers the channel without its former company binding.

Discord installs bots at server scope; NocoSupport registers individual channels on their first relevant mention. See [Discord's Gateway events](https://docs.discord.com/developers/events/gateway-events).

### Updating an existing bot's file permission

Open the invite link shown in Settings → Discord again for each server, or open Server Settings → Roles → the bot role and enable Attach Files. Channel permission overrides must also allow it in the support channels. No new privileged intent is needed. Without Attach Files, words still go through and the customer sees the number of files not sent.
