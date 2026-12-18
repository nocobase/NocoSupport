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
    "expected": "The new draft shows the approvers configured for the item at creation and has no pending decision.",
    "permission": true
  },
  {
    "key": "approvals.edit",
    "title": "Revise a draft request",
    "expected": "The draft shows the revised description.",
    "permission": true
  },
  {
    "key": "approvals.move",
    "title": "Move a draft to another ticket",
    "expected": "The draft references the new ticket and its history records the move.",
    "permission": true
  },
  {
    "key": "approvals.submit",
    "title": "Submit a request to the designated approver",
    "expected": "The submitted request is pending with the approver allowed by the original workflow settings.",
    "permission": true
  },
  {
    "key": "approvals.submit-original",
    "title": "Submit a draft after an administrator replaces or clears the approvers",
    "expected": "The confirmation lists only the draft's original approvers, and the request is pending with the selected approver.",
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
    "expected": "Only the assigned approver can make the decision and the request shows Approved.",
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
    "expected": "Only the applicant can return the request to Withdrawn.",
    "permission": true
  },
  {
    "key": "approvals.resubmit",
    "title": "Resubmit a withdrawn request",
    "expected": "The corrected request returns to Pending under its existing number.",
    "permission": true
  },
  {
    "key": "approvals.resubmit-original",
    "title": "Resubmit a withdrawn request after an administrator replaces or clears the approvers",
    "expected": "The confirmation lists only the original approvers, and the same request returns to Pending with the selected approver.",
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
  }
]
```
