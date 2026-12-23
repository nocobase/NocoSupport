---
function: Customer API
---

```json
[
  {
    "key": "api-channel.company-scope",
    "title": "Read tickets with a company’s API key",
    "expected": "Only that company’s API tickets are available. Another company’s ticket is hidden and staff endpoints refuse the key.",
    "permission": true
  },
  {
    "key": "api-channel.create",
    "title": "Open a ticket from another system",
    "expected": "Replaying a submission with the same operation key or external reference returns the original ticket.",
    "permission": true
  },
  {
    "key": "api-channel.message",
    "title": "Continue an API conversation",
    "expected": "The customer system reads the public exchange without internal work.",
    "permission": true
  },
  {
    "key": "api-channel.upload",
    "title": "Exchange files through the customer API",
    "expected": "The caller retrieves its conversation’s files but cannot read another customer’s files.",
    "permission": true
  },
  {
    "key": "api-channel.limit",
    "title": "Resume writes after reaching the rate limit",
    "expected": "A throttled operation can use its unspent key in the next minute."
  },
  {
    "key": "api-channel.failed-key-limit",
    "title": "Keep working while wrong keys are throttled from the same address",
    "expected": "Past the failed-key limit, every wrong or made-up key from that address gets RATE_LIMITED until the next minute, whatever forwarding headers it sends, while a valid key from the same address, used before or not, still reads tickets.",
    "permission": true
  },
  {
    "key": "api-channel.rotate",
    "title": "Replace a company’s access key",
    "expected": "Only the replacement key works.",
    "permission": true
  },
  {
    "key": "api-channel.revoke",
    "title": "Revoke an integration’s access",
    "expected": "The revoked key can no longer read tickets.",
    "permission": true
  },
  {
    "key": "api-channel.remove",
    "title": "Delete a revoked access",
    "expected": "The retired access disappears from the list.",
    "permission": true
  },
  {
    "key": "api-channel.webhook",
    "title": "Subscribe a company to webhook events",
    "expected": "The saved subscription reveals its signing secret only once.",
    "permission": true
  },
  {
    "key": "api-channel.narrow-events",
    "title": "Stop receiving selected webhook events",
    "expected": "The delivery log shows queued notices and retries for removed events as canceled. The receiver still gets notices for retained events.",
    "permission": true
  },
  {
    "key": "api-channel.secret",
    "title": "Replace a webhook signing secret",
    "expected": "A new secret is shown once for the existing subscription.",
    "permission": true
  },
  {
    "key": "api-channel.test",
    "title": "Check a webhook configuration",
    "expected": "The delivery list shows the result of the test notice.",
    "permission": true
  },
  {
    "key": "api-channel.retry",
    "title": "Resend a failed webhook delivery",
    "expected": "The selected failed notice is submitted again.",
    "permission": true
  },
  {
    "key": "api-channel.unsubscribe",
    "title": "Stop webhook delivery",
    "expected": "Removing the webhook preserves its delivery log.",
    "permission": true
  }
]
```
