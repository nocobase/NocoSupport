---
function: Chat intake
---

```json
[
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
    "expected": "A known number’s ticket belongs to its matching contact."
  },
  {
    "key": "chat.wechat",
    "title": "Handle a WeChat customer request",
    "expected": "The waiting customer’s message becomes a ticket after binding."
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
