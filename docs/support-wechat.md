# Support over WeChat customer service

A customer writes to your customer service account (微信客服) from WeChat, which opens a ticket; further messages continue it, and support replies from the ticket. It goes through WeCom's API, so you need a WeCom enterprise; your customers need only WeChat. It is one to one: WeCom does not let bots into external groups.

How this channel compares with the other chats on files and on groups or channels that change: [What each chat channel keeps in step](support-chat-capabilities.md).

## How it works

- A customer opens an account's link and writes. They appear under Settings → WeChat customer service, and are told their message arrived.
- WeChat says nothing that matches a contact, so someone binds each customer to a company and contact once. Messages from before that are kept and picked up then.
- After that, a message continues their open ticket, reopens a finished one within the reopen period, and past that opens a new one.
- Images, voice, video and files they send are kept on the ticket. A reply goes back as plain text with Markdown marks removed and can include attachments. PNG/JPEG images and MP4 videos up to 10 MB use their native message types; other files use file messages, up to 20 MB.

## WeChat's limits on replies

A reply can reach the customer **within 48 hours of their last message, and five messages at most, until they write again**. Both show above the ticket's reply box, and a reply refused for either says why beside it. A reply outside these fails at once and tells the ticket's owner. WeChat cuts a message at 2,048 bytes, about 680 Chinese characters, so a longer reply goes as several and uses up that many of the five. Each successfully sent attachment also consumes one. The body reserves its quota first; attachments that do not fit or are refused are counted in that body, without an extra notice message. Media is attempted before the body so synchronous refusals can be included in it. Successful parts are recorded in the existing delivery payload so retries count them and do not resend them. Temporary media uploads use the existing customer-service app secret; no new callback events are needed.

## Setting it up

1. In WeCom's admin console, under WeChat Customer Service, turn on the API and choose a self-built app to call it. Choose the accounts it manages. **WeCom's own reception rules stop applying to those accounts**, so do this with a dedicated account or when you are ready to move over.
2. In Settings → WeChat customer service (`/settings/wechat`), enter the Corp ID and the app's secret. They are checked with WeCom before saving and the secret is encrypted with the application's master keys (`secrets`), which must be configured.
3. Enter the URL, Token and EncodingAESKey the page then shows in the self-built app's message receiving settings. WeCom checks the address when you save there, so it must be public.
4. Get an account's link from the same page and put it where customers will find it.

The connection itself, the Corp ID, the secret and the callback's token and key, is kept by the `@nocobase/app-plugin-wechat` plugin as a connection, so it also shows under System settings → Integrations → Connections, with its test and recent runs. The callback URL stays the one shown on this page (`/webhooks/wechat` under the deployment's public origin): an address already entered in WeCom's console keeps working. WeCom's GET check of that address is answered there for this connection, and each callback goes into the connection's inbox, which keeps it before it is handled, so a callback that arrives while handling fails is not lost.

Configuration lives in the plugin's `wechat` section (`apiBase` for tests, `schedule: false` to stop the ten-minute fetch in a process); it was `supportWechat` before.

A self-built app created since June 2022 must list the server's public IP among its trusted IPs, or calls are refused with code 60020; its visibility must include the colleagues who receive customers, or they are refused with 60030. The callback must be a public domain rather than an IP, and WeCom checks that its registration matches or is related to your enterprise.

## What to expect

- **Automatic replies.** What the bot says by itself is set under Automatic replies on this page: a new ticket's confirmation, which can be turned off, what someone not yet recognised is told, and the note under a reply whose attachments did not go. Each is kept in twelve languages, as a mailbox's acknowledgement is, and the customer gets the one in their language: the ticket's, else the agents' reading of it while translating is on, else the script it is plainly written in; English when none of these says. A file sent alone shows on the ticket as just that file, and one the upload policy refuses is listed under the message with why. Each reply is marked with how its send went, the customer seeing it from your business account.
- **Delivery.** WeCom taking a message does not mean it arrived. If it fails later, the reply shows as failed on the ticket and its owner is told.
- **Outages.** WeCom keeps messages for three days and files for three days, and says its callbacks can be lost, so the application also fetches every ten minutes (`wechat.schedule`). What is older than three days when it comes back is gone. A file WeCom no longer has is noted in the message instead.
- **History.** What was written before you connected is not brought in.
- **Receptionists.** Sessions stay with the API, and what someone writes in the WeCom client is not recorded on the ticket. Answer from the ticket. WeCom documents sending through the API only while a session has not gone to a person, so a session moved to a receptionist in the client may stop accepting replies.
- **Repeats.** A retry after a lost answer can repeat a reply, which also uses up one of the five.
- **No greeting.** A customer who opens the link sees no welcome message until they write.
