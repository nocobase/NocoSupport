---
function: Tickets
---

```json
[
  {
    "key": "tickets.create",
    "title": "Record a customer issue by hand",
    "expected": "One numbered ticket belongs to the selected company and contact even when the submission is repeated.",
    "permission": true
  },
  {
    "key": "tickets.find",
    "title": "Find a ticket by number",
    "expected": "An exact number match appears ahead of partial matches."
  },
  {
    "key": "tickets.read",
    "title": "Read a customer update in My tickets",
    "expected": "The opened conversation shows the latest message and loses its unread indicator for that agent.",
    "permission": true
  },
  {
    "key": "tickets.switch",
    "title": "Review another ticket from the queue",
    "expected": "After switching tickets and refreshing, the conversation, translated text, and summary all belong to the selected ticket."
  },
  {
    "key": "tickets.assign-owner",
    "title": "Assign a ticket to a colleague",
    "expected": "A supervisor’s selection becomes the ticket owner. Agents without assignment access can claim unowned tickets but cannot assign a colleague.",
    "permission": true
  },
  {
    "key": "tickets.claim",
    "title": "Take responsibility for an unassigned ticket",
    "expected": "The first claimant becomes its owner and a second claim cannot displace them.",
    "permission": true
  },
  {
    "key": "tickets.participate",
    "title": "Contribute to another agent’s ticket",
    "expected": "A colleague who adds a note or changes the status or substatus appears once as a participant, even after further changes. The owner stays the same.",
    "permission": true
  },
  {
    "key": "tickets.edit",
    "title": "Rename a customer-submitted ticket",
    "expected": "The new title appears while the customer’s original description remains intact.",
    "permission": true
  },
  {
    "key": "tickets.edit-conflict",
    "title": "Recover from a concurrent ticket edit",
    "expected": "The stale save returns a 409 conflict with the latest ticket. Its title, tags, and participants still match the winning edit."
  },
  {
    "key": "tickets.service",
    "title": "Change the service used for a ticket",
    "expected": "The ticket shows the selected service from the customer’s contract.",
    "permission": true
  },
  {
    "key": "tickets.reply",
    "title": "Answer a customer in the portal",
    "expected": "The customer can read the public answer in the conversation without any internal notes.",
    "permission": true
  },
  {
    "key": "tickets.files",
    "title": "Share a file in a ticket reply",
    "expected": "The recipient can download the attached file but cannot retrieve a private note’s attachment.",
    "permission": true
  },
  {
    "key": "tickets.note",
    "title": "Record internal work on a customer ticket",
    "expected": "The timeline shows an internal note separate from the customer reply.",
    "permission": true
  },
  {
    "key": "tickets.correct-note",
    "title": "Correct an internal note",
    "expected": "The author’s correction appears in the timeline without changing another entry.",
    "permission": true
  },
  {
    "key": "tickets.remove-note",
    "title": "Delete an internal note",
    "expected": "The timeline retains the note’s place without the deleted text.",
    "permission": true
  },
  {
    "key": "tickets.pause",
    "title": "Put work on hold",
    "expected": "The ticket enters the default waiting state.",
    "permission": true
  },
  {
    "key": "tickets.resume",
    "title": "Resume scheduled work when its hold expires",
    "expected": "The ticket returns to open work without a pending pause."
  },
  {
    "key": "tickets.resolve",
    "title": "Mark an issue resolved",
    "expected": "The ticket is finished with the resolved status.",
    "permission": true
  },
  {
    "key": "tickets.close",
    "title": "Close a ticket",
    "expected": "The ticket moves to the closed state and leaves active work.",
    "permission": true
  },
  {
    "key": "tickets.reopen",
    "title": "Reopen a finished ticket",
    "expected": "The ticket is open again and its earlier history is retained.",
    "permission": true
  },
  {
    "key": "tickets.wait",
    "title": "Close an unanswered request after the waiting period",
    "expected": "The waiting ticket closes according to the policy saved with it."
  },
  {
    "key": "tickets.merge",
    "title": "Consolidate duplicate requests from the same customer",
    "expected": "The source retains its conversation and points to the target, where subsequent messages belong.",
    "permission": true
  },
  {
    "key": "tickets.delete-manual",
    "title": "Delete a ticket entered by hand",
    "expected": "When a supervisor deletes a manual ticket without approvals, it disappears from open ticket lists and the affected sidebar counts decrease without a refresh. Other tickets no longer suggest it as a possible match. Agents cannot delete tickets, and channel tickets remain protected.",
    "permission": true
  },
  {
    "key": "tickets.defer",
    "title": "Put a finished ticket back on hold",
    "expected": "The ticket moves directly from done to waiting.",
    "permission": true
  },
  {
    "key": "tickets.postpone",
    "title": "Explain a postponed response",
    "expected": "The reason is recorded in the ticket timeline.",
    "permission": true
  }
]
```
