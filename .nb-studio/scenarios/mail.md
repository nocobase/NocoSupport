---
function: Support mailboxes
---

```json
[
  {
    "key": "mail.identity",
    "title": "Create a dedicated mailbox identity",
    "expected": "The new service identity can be selected without staff privileges.",
    "permission": true
  },
  {
    "key": "mail.server",
    "title": "Set up an incoming and outgoing mail server",
    "expected": "The new server is immediately available for mailbox setup.",
    "permission": true
  },
  {
    "key": "mail.edit-server",
    "title": "Change a mail server",
    "expected": "The mail service picks up the revised settings without a restart.",
    "permission": true
  },
  {
    "key": "mail.restricted-server",
    "title": "Save a mail server with a restricted incoming or outgoing address",
    "expected": "The server is rejected and the saved settings stay unchanged.",
    "permission": true
  },
  {
    "key": "mail.restricted-connection",
    "title": "Connect a mailbox after a saved server name starts resolving to a restricted address",
    "expected": "The connection is refused without revealing a port or TLS diagnostic, and no account is added.",
    "permission": true
  },
  {
    "key": "mail.remove-server",
    "title": "Remove an unused mail server",
    "expected": "The server disappears from the configuration list.",
    "permission": true
  },
  {
    "key": "mail.connect",
    "title": "Connect a support mailbox with mail server credentials",
    "expected": "The selected mailbox can synchronize mail for support.",
    "permission": true,
    "requires": ["mail"]
  },
  {
    "key": "mail.authorize",
    "title": "Authorize a support mailbox through its provider",
    "expected": "The provider returns the user to setup with the selected account authorized.",
    "permission": true,
    "requires": ["mail"]
  },
  {
    "key": "mail.connect-unconfigured",
    "title": "Connect a mailbox before its mail server is configured",
    "expected": "The connection request returns HTTP 400 and explains that the selected mail provider is not configured or is disabled.",
    "permission": true
  },
  {
    "key": "mail.authorize-unconfigured",
    "title": "Authorize a mailbox before its OAuth provider is configured",
    "expected": "The authorization request returns HTTP 400 and explains that the selected mail provider is not configured or is disabled.",
    "permission": true
  },
  {
    "key": "mail.draft-invalid-account",
    "title": "Save a mail draft with a malformed account ID",
    "expected": "The draft request returns HTTP 400 and identifies accountId as the invalid field.",
    "permission": true
  },
  {
    "key": "mail.pause",
    "title": "Pause an active mailbox",
    "expected": "New mail is not consumed while the mailbox is disabled.",
    "permission": true
  },
  {
    "key": "mail.resume",
    "title": "Resume a paused mailbox",
    "expected": "Mail intake resumes without importing the disabled interval.",
    "permission": true
  },
  {
    "key": "mail.delete",
    "title": "Retire an unused mailbox",
    "expected": "The unused account disappears and a mailbox with prior traffic is preserved.",
    "permission": true
  },
  {
    "key": "mail.intake",
    "title": "Turn a known sender’s message into a ticket",
    "expected": "The message produces a single email ticket even after replay."
  },
  {
    "key": "mail.pending-attachment",
    "title": "Download an attachment from pending mail",
    "expected": "The message details list the attachment, and the downloaded file has the original name and contents.",
    "permission": true
  },
  {
    "key": "mail.ignore",
    "title": "Ignore mail from a sender",
    "expected": "Other waiting messages from the same sender are set aside.",
    "permission": true
  },
  {
    "key": "mail.restore",
    "title": "Return ignored mail for processing",
    "expected": "The selected message leaves the ignored queue.",
    "permission": true
  },
  {
    "key": "mail.retry",
    "title": "Recover a failed incoming attachment",
    "expected": "A retry imports the message and file without duplicating work.",
    "permission": true
  },
  {
    "key": "mail.cc",
    "title": "Change who receives copies of a reply",
    "expected": "The reply uses the manually selected recipients.",
    "permission": true
  },
  {
    "key": "mail.deliver",
    "title": "Answer by email with attachments",
    "expected": "The sender receives the public reply with the attached files in the email thread.",
    "requires": ["mail"]
  },
  {
    "key": "mail.delivery-backlog",
    "title": "Send a new reply after a full batch of permanent failures",
    "expected": "The customer receives the new reply while the 100 older undeliverable messages remain marked as failed.",
    "requires": ["mail"]
  },
  {
    "key": "mail.delivery-recovery",
    "title": "Resume queued replies after a temporary mail outage",
    "expected": "After increasingly spaced retries, the mail server accepts the due replies in the order they were written, once each.",
    "requires": ["mail"]
  },
  {
    "key": "mail.retry-recipient",
    "title": "Resend a failed ticket reply after restoring the recipient",
    "expected": "The customer receives the selected reply and the ticket shows it as accepted.",
    "permission": true,
    "requires": ["mail"]
  },
  {
    "key": "mail.sent-copy-thread",
    "title": "Continue a conversation after a sent copy is recovered",
    "expected": "A customer reply without a ticket number appears on the original ticket when it references the recovered sent message.",
    "requires": ["mail"]
  },
  {
    "key": "mail.resend",
    "title": "Retry a failed send from the mailbox log",
    "expected": "The log shows a new send result for the selected message.",
    "permission": true,
    "requires": ["mail"]
  },
  {
    "key": "mail.retry-sync",
    "title": "Retry a failed mailbox sync",
    "expected": "The mailbox log shows a new attempt for the failed synchronization.",
    "permission": true,
    "requires": ["mail"]
  },
  {
    "key": "mail.cancel-sync",
    "title": "Stop a running mailbox sync",
    "expected": "The selected synchronization stops and its log shows the cancellation.",
    "permission": true,
    "requires": ["mail"]
  }
]
```
