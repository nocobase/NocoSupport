---
function: Chat intake
---

```json
[
  {
    "key": "chat.reply-language",
    "title": "Customize chat replies in the interface language",
    "expected": "All reply fields open in the interface language and switch together when another language is selected."
  },
  {
    "key": "chat.bind",
    "title": "Associate a Feishu group with a company",
    "expected": "The selected company is submitted for that group.",
    "permission": true
  },
  {
    "key": "chat.unbind",
    "title": "Unbind a Slack channel",
    "expected": "The selected channel is unbound after confirmation.",
    "permission": true
  },
  {
    "key": "chat.remove",
    "title": "Remove a defunct group",
    "expected": "The removed group leaves the active list.",
    "permission": true
  },
  {
    "key": "chat.match",
    "title": "Match a chat participant to a contact",
    "expected": "The contact shows the selected channel identity.",
    "permission": true
  },
  {
    "key": "chat.unmatch",
    "title": "Clear a contact’s chat identity",
    "expected": "The association is gone without deleting the contact.",
    "permission": true
  },
  {
    "key": "chat.classify",
    "title": "Distinguish a colleague from a customer",
    "expected": "A colleague’s messages in a shared group do not start customer tickets.",
    "permission": true
  },
  {
    "key": "chat.slack",
    "title": "Open a support issue with a Slack mention",
    "expected": "A repeated mention event creates only one ticket."
  },
  {
    "key": "chat.slack-attachments",
    "title": "Send troubleshooting files with a Slack message",
    "expected": "The ticket shows the files that synced and a note directing staff to Slack for any attachments that could not be downloaded."
  },
  {
    "key": "chat.discord",
    "title": "Process a Discord mention after binding",
    "expected": "The waiting mention becomes a ticket with a thread."
  },
  {
    "key": "chat.teams",
    "title": "Process a Teams channel mention",
    "expected": "The bound conversation produces a ticket for the mention."
  },
  {
    "key": "chat.feishu",
    "title": "Continue a Feishu support thread",
    "expected": "Follow-up messages remain on the same ticket."
  },
  {
    "key": "chat.whatsapp",
    "title": "Start a WhatsApp conversation",
    "expected": "A number stored with spaces or hyphens opens a ticket for the one matching current contact, even if many numbers share its last four digits.",
    "requires": ["device"]
  },
  {
    "key": "chat.ambiguous-number",
    "title": "Review an incoming WhatsApp message with more than one matching contact",
    "requires": ["device"],
    "expected": "The conversation waits for manual assignment when two current contacts match the full or local number."
  },
  {
    "key": "chat.wechat",
    "title": "Handle a WeChat customer request",
    "expected": "The waiting customer’s message becomes a ticket after binding."
  },
  {
    "key": "chat.wechat-address",
    "title": "Verify the WeCom callback address",
    "expected": "The address returns the decrypted challenge only for a correctly signed request with complete callback settings and a timestamp within 300 seconds of the server clock."
  },
  {
    "key": "chat.wechat-reject",
    "title": "Keep invalid WeCom callbacks out of the inbox",
    "expected": "No event enters the inbox when callback credentials or signed fields are missing or blank, the timestamp is malformed or more than 300 seconds off, or the encrypted message has invalid padding."
  },
  {
    "key": "chat.resend",
    "title": "Retry a failed group reply",
    "expected": "The selected reply is submitted for delivery again.",
    "permission": true
  },
  {
    "key": "chat.templates",
    "title": "Refresh WhatsApp message templates",
    "expected": "The template picker reflects the current approved templates from Meta.",
    "permission": true,
    "requires": ["device"]
  },
  {
    "key": "chat.new-connection",
    "title": "Send the first outbound message through a new WhatsApp, Teams, or WeCom connection",
    "expected": "The recipient sees the message exactly once without an application restart or an incoming message to activate the connection.",
    "requires": ["device"]
  },
  {
    "key": "chat.reconnect",
    "title": "Reconnect a support channel without changing its ticket author",
    "expected": "New tickets show the same service account as earlier tickets from that channel, and other connections keep their settings.",
    "permission": true,
    "requires": ["device"]
  },
  {
    "key": "chat.merged",
    "title": "Continue a WhatsApp or WeCom conversation after a ticket merge",
    "expected": "The next message appears on the final open ticket for that conversation without creating a new ticket.",
    "requires": ["device"]
  },
  {
    "key": "chat.real",
    "title": "Deliver a chat response to a customer",
    "expected": "The customer sees the reply in the originating chat.",
    "requires": ["device"]
  },
  {
    "key": "chat.filter",
    "title": "Find a bound chat group",
    "expected": "The list reflects the selected company and search terms."
  },
  {
    "key": "chat.template",
    "title": "Respond with an approved WhatsApp template",
    "expected": "The reply includes the selected template and every required substitution."
  }
]
```
