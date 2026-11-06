# Support in Discord

Customers open and follow tickets from a Discord channel, and support answers from the ticket. One deployment connects one bot, which can sit in any number of servers: your own, with a channel for each customer, or theirs.

## How it works

- Someone in a bound channel mentions the bot: that opens a ticket, and the bot opens a thread on their message and answers there with its number. Mentioned inside a thread that already exists, or in a forum post, it uses that thread.
- Whatever is written in that thread joins the ticket as a customer message, under the same rules as the portal: it resumes a paused ticket, reopens a finished one within the reopen period, and is refused with a note after it.
- A support reply on the ticket goes back into the thread. Internal notes do not.
- Other conversation in the channel is dropped on arrival and never stored.

## Setting it up

1. At discord.com/developers, create an application and add a bot. Copy its token.
2. On the application's Bot page, turn on the Message Content intent. Saving is refused without it, because the bot could not read what is written in a thread. A bot in 100 servers or more needs Discord's approval for this.
3. In Settings → Discord (`/settings/discord`), enter the token. It is checked with Discord before saving and encrypted with the application's master keys (`secrets`), which must be configured.
4. Open the invite link the page then shows, to add the bot to a server. It asks for View Channels, Send Messages, Create Public Threads, Send Messages in Threads and Read Message History.
5. If your colleagues and your customers share a server, enter the IDs of the roles your colleagues hold. See below.

Then mention the bot in a channel. The channel appears in settings; bind it to a company and a default contact. Messages from before the binding are kept and picked up then.

A self-hosted deployment needs no public address for this: the connection is outbound, over Discord's Gateway.

## What to expect

- **Mention the bot, not its role.** Discord also offers a role named after the bot; mentioning that role does not count as mentioning the bot.
- **Contacts.** Every ticket from a channel goes under its default contact. A message is signed with its sender's name in that server.
- **Colleagues.** Discord has no notion of organizations in a server, so it cannot say who is yours. Someone holding one of the roles in settings writing in a ticket's thread is recorded as an internal note, not as the customer. With no roles set, everyone counts as the customer, which also makes it a simple place to try this out.
- **Attachments.** Files do not cross in either direction. A customer's file is noted in the message; a reply's attachments are mentioned by count.
- **Long replies.** Discord takes 2,000 characters in a message; a longer reply goes out as several, cut at a line or a word.
- **Mentions.** A reply never pings anyone, even if it contains `@everyone`.
- **Quiet threads.** Discord archives a thread after a week without messages. Writing in it, from either side, brings it back. A thread a moderator has locked refuses replies, which then tell the ticket's owner.
- **Failures.** A message that cannot be handled is retried over about an hour and a half, then shows in settings with a way to try again. A reply that cannot be sent is retried the same way, then tells the ticket's owner and can be sent again from the ticket; one Discord will not take because of permissions or a locked thread tells them at once. Discord drops a repeated send only within a few minutes, so a retry after a lost answer can occasionally repeat a reply.
- **Downtime.** Discord does not keep events for a bot that is away beyond a short resume. What is written while the application is down is not picked up afterwards; the customer has to write again.
- **Several processes.** Each opens a connection and each receives every event; a repeated message is dropped by its ID. `SUPPORT_DISCORD_GATEWAY=false` keeps a process off the connection.
