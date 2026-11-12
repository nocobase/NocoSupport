# Support in Feishu

Customers open and follow tickets from a Feishu group, and support answers from the ticket. One deployment connects one Feishu custom app.

## How it works

- Someone in a bound group mentions the bot: that opens a ticket, and the bot answers in the thread with its number.
- Whatever is written in that thread joins the ticket as a customer message, under the same rules as the portal: it resumes a paused ticket, reopens a finished one within the reopen period, and is refused with a note after it.
- A support reply on the ticket goes back into the thread. Internal notes do not.
- Other conversation in the group is dropped on arrival and never stored.

## Setting it up

1. On the Feishu Open Platform, create a custom app and enable the bot capability.
2. Grant `im:message.group_at_msg:readonly` to receive mentions, `im:message:send_as_bot` to reply, and `im:chat:readonly` to read the group's name. Grant `im:message.group_msg` as well: without it Feishu sends only messages that mention the bot, so a customer replying in a ticket's thread is heard only when they mention it. It is a sensitive scope that lets the app receive every message in its groups; this application stores only those belonging to a ticket. Grant `im:resource` and `im:message:readonly` so that files pass: the first uploads a reply's attachments into the thread, the second downloads what the group posts.
3. Under event subscription, choose the long connection and subscribe to `im.message.receive_v1`, and to `im.chat.disbanded_v1` so that a disbanded group is removed by itself. Feishu saves this only while a connection is live, so save the app in Settings → Feishu first.
4. To join a customer's external group, turn on external sharing in the version's details. This is for custom apps of a certified organization, and the person adding the bot must belong to your organization.
5. Publish the version.
6. In Settings → Feishu (`/settings/feishu`), enter the App ID and App Secret. They are checked with Feishu before saving, and the secret is encrypted with the application's master keys (`secrets`), which must be configured.

Then add the bot to a group and mention it. A topic group suits support best: everything said there is in a topic, so a customer cannot add to a ticket outside its thread by mistake, as they can in an ordinary group by writing without replying in the thread. Choose topics when creating the group, or change its mode in the group's settings. The group appears in settings; bind it to a company, and optionally a default contact for anyone the channel cannot name. Messages from before the binding are kept and picked up then. Nothing is said in the group while it waits; whoever may bind it (the channel's settings `update`, and the administrators) gets one inbox notice for it. A new ticket's confirmation in the group shows under the ticket's creation on its timeline, and a failed one is sent again from the channel's card.

## What to expect

- **Contacts.** A ticket goes under whoever asked. The first time someone writes, they are found by name among the bound company's employed contacts; with no single match, a contact is made for them under that name, and the channel's id for them is remembered (`supportImPeople`), so their later tickets go under the same contact. Only someone the channel cannot name falls back to the group's default contact, which is optional, or, without one, to a contact made under a placeholder. A contact's page shows every group channel that is on: who they are there, let go to make the next message match again, or someone who wrote in the company's groups matched to them by hand. What opens a ticket is unsigned, being its contact's own words; what is written in its thread is signed with the writer's name.
- **Colleagues in an external group.** Someone from your own organization writing in a ticket's thread is recorded as a support reply signed with their name, not as the customer: the customer read it, so it meets the response timers as any reply does, and it is not posted to the thread again. In an internal group everyone counts as the customer, which also makes it a simple place to try this out.
- **A group that is gone.** Remove it from its row's menu in settings: what waits or failed there and replies not yet sent are dropped, and its tickets no longer reply into it, while the tickets and their timelines stay. With `im.chat.disbanded_v1` subscribed, a disbanded group is removed this way by itself. If the bot is mentioned there again, the group comes back unbound.
- **Attachments.** Files cross both ways. Images, files, videos and voice messages posted in a ticket's thread, and images inside rich text, are kept on the ticket under the upload policy; a message of files alone reads "(sent a file)". One the policy refuses by count, size or type, or Feishu does not hand over, is noted in the message where it was and stays in the group: Feishu does not hand over an external group's files, nor any without `im:message:readonly`. A reply's attachments follow its words into the thread, each as its own message: an image Feishu can show (up to 10 MB) as an image, anything else as a file. Files over 30 MB, and any Feishu refuses (without `im:resource`, say), stay behind and the thread is told how many.
- **Failures.** A message that cannot be handled is retried over about an hour and a half, then shows in settings with a way to try again. A reply that cannot be sent is retried the same way, then tells the ticket's owner and can be sent again from the ticket.
- **Several processes.** Each opens a connection and Feishu delivers each event to one of them; a repeated event is dropped by its message id. `SUPPORT_FEISHU_LONG_CONNECTION=false` keeps a process off the connection.
