---
function: Approvals
---

```json
[
  {
    "key": "approvals.tab-totals",
    "title": "Compare approval queues",
    "expected": "Tab counts stay visible while a different approval list loads."
  },
  {
    "key": "approvals.draft",
    "title": "Save an approval for later",
    "expected": "The applicant sees a draft linked to the selected ticket. No supervisor has a pending decision for it.",
    "permission": true
  },
  {
    "key": "approvals.edit",
    "title": "Revise a draft request",
    "expected": "The draft shows the revised description.",
    "permission": true
  },
  {
    "key": "approvals.submit",
    "title": "Submit a ticket request for approval",
    "expected": "The request appears in the supervisors’ pending queue under the current approval definition.",
    "permission": true
  },
  {
    "key": "approvals.ticket-participation",
    "title": "Contribute to another agent’s ticket through an approval",
    "expected": "Each colleague who submits, approves, or rejects a request appears once as a participant on the ticket. The ticket owner stays off the participant list.",
    "permission": true
  },
  {
    "key": "approvals.queue",
    "title": "Find requests awaiting a decision",
    "expected": "The approval list reflects the chosen status and item.",
    "permission": true
  },
  {
    "key": "approvals.decide-assigned",
    "title": "Approve a submitted request",
    "expected": "One eligible supervisor’s decision marks the request Approved and clears it from the other supervisors’ pending queues.",
    "permission": true
  },
  {
    "key": "approvals.reject",
    "title": "Decline a request with a reason",
    "expected": "The request is rejected with the reason and cannot be rejected without one.",
    "permission": true
  },
  {
    "key": "approvals.withdraw",
    "title": "Withdraw a pending request",
    "expected": "The applicant sees a final Withdrawn request with no option to resubmit.",
    "permission": true
  },
  {
    "key": "approvals.resubmit",
    "title": "Resubmit a returned request",
    "expected": "The same request returns to the supervisors’ pending queue with the applicant’s corrections.",
    "permission": true
  },
  {
    "key": "approvals.comment",
    "title": "Discuss an approval",
    "expected": "The comment stays in the approval history and the other party receives a notification.",
    "permission": true
  },
  {
    "key": "approvals.delete-draft",
    "title": "Discard an approval draft",
    "expected": "Deleting a draft as the applicant removes its attachments from storage. Another agent cannot delete the draft, and submitted requests keep their attachments.",
    "permission": true
  },
  {
    "key": "approvals.reload",
    "title": "Continue editing a draft after another person updates its attachments",
    "expected": "Loading the latest draft shows the current attachments. Saving a description change preserves those files."
  },
  {
    "key": "approvals.return",
    "title": "Send a request back for changes",
    "expected": "The applicant sees the supervisor’s reason and can edit the returned request.",
    "permission": true
  },
  {
    "key": "approvals.cancel-returned",
    "title": "Withdraw a returned request",
    "expected": "The returned request leaves the applicant’s editable requests and cannot be submitted again.",
    "permission": true
  },
  {
    "key": "approvals.all",
    "title": "Review requests across the team",
    "expected": "A supervisor can open All and read another applicant’s request. An agent without the team grant has no All tab.",
    "permission": true
  },
  {
    "key": "approvals.notice",
    "title": "Follow an approval notification",
    "expected": "The notification opens the matching approval by number in the reader’s view.",
    "permission": true
  },
  {
    "key": "approvals.ticket-card",
    "title": "Review approvals from a ticket",
    "expected": "The ticket shows submitted requests, with details only for authorized readers and drafts only for their applicants.",
    "permission": true
  },
  {
    "key": "approvals.merged",
    "title": "Submit a draft after its ticket was merged",
    "expected": "The applicant sees why submission was refused and the draft stays out of the pending queue.",
    "permission": true
  },
  {
    "key": "approvals.no-supervisor",
    "title": "Request approval with no supervisor available",
    "expected": "Submission reports that nobody can decide and leaves no pending approval.",
    "permission": true
  },
  {
    "key": "approvals.protect-ticket",
    "title": "Keep a ticket referenced by a draft",
    "expected": "Deletion is refused and the ticket and its draft remain available.",
    "permission": true
  },
  {
    "key": "approvals.availability",
    "title": "Pause new support approval submissions",
    "expected": "After an administrator closes submissions in Approvals, agents can no longer start a support request.",
    "permission": true
  }
]
```
