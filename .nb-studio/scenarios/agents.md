---
function: Ticket assistance
---

```json
[
  {
    "key": "agents.company-title",
    "title": "Ask the assistant for other company tickets by title",
    "expected": "The results include only other visible tickets for the same company whose titles contain the search text regardless of capitalization.",
    "permission": true
  },
  {
    "key": "agents.reply-language",
    "title": "Reply to a customer after translating the title and several messages",
    "expected": "The suggested reply language follows the customer's latest messages even when the title is translated last in a different language."
  },
  {
    "key": "agents.triage",
    "title": "Triage a new ticket",
    "expected": "The timeline identifies the tags and priority applied by the agent."
  },
  {
    "key": "agents.protect",
    "title": "Keep a priority chosen by a colleague",
    "expected": "Automatic triage leaves a manually raised priority intact."
  },
  {
    "key": "agents.investigate",
    "title": "Investigate a customer issue",
    "expected": "The ticket receives a single internal investigation note with known sources.",
    "permission": true
  },
  {
    "key": "agents.again",
    "title": "Request a fresh investigation",
    "expected": "A new investigation run appears for the selected ticket.",
    "permission": true
  },
  {
    "key": "agents.summary",
    "title": "Find the next step on an open ticket",
    "expected": "A single summary tells the team where the issue stands and what to do next."
  },
  {
    "key": "agents.ask",
    "title": "Ask the assistant about a ticket",
    "expected": "The answer appears in the requester’s conversation on that ticket.",
    "permission": true
  },
  {
    "key": "agents.current-notes",
    "title": "Ask the assistant to recap a ticket after deleting an internal note",
    "expected": "The recap includes the remaining note and the customer conversation in order and omits the deleted note."
  },
  {
    "key": "agents.stop",
    "title": "Interrupt an assistant answer",
    "expected": "The user can stop the active answer without submitting a second question. Answers in other people’s conversations on the ticket continue.",
    "permission": true
  },
  {
    "key": "agents.draft-task",
    "title": "Ask for a task draft",
    "expected": "The suggested task appears for review without creating a task.",
    "permission": true
  },
  {
    "key": "agents.run-details",
    "title": "Review the work behind a ticket agent run",
    "expected": "Ticket viewers see the run details for that ticket. People without ticket viewing permission receive a 403 response with no run details.",
    "permission": true
  },
  {
    "key": "agents.evidence",
    "title": "Review how an assistant answered",
    "expected": "The requester sees the exchange while colleagues see only the shared steps and effects. People without ticket viewing permission receive a 403 response.",
    "permission": true
  },
  {
    "key": "agents.draft",
    "title": "Prepare a cited reply",
    "expected": "The unsent draft lists only the cited sources available to its author, even if some citations are invalid.",
    "permission": true
  },
  {
    "key": "agents.draft-gap",
    "title": "Track a question a reply draft cannot answer",
    "expected": "When the draft cites no sources or only nonexistent ones, the question it identifies as unanswered appears in the ticket’s open knowledge gaps."
  },
  {
    "key": "agents.reply-source",
    "title": "Check what prompted the latest customer reply",
    "expected": "Ticket insights identify the trigger and the person who authorized the latest reply, or just the trigger if no authorizer was recorded."
  },
  {
    "key": "agents.dismiss",
    "title": "Discard a suggested reply",
    "expected": "The draft is set aside without sending a message.",
    "permission": true
  },
  {
    "key": "agents.send",
    "title": "Send a reviewed draft",
    "expected": "The sent draft leaves the suggestion area.",
    "permission": true
  },
  {
    "key": "agents.automatic",
    "title": "Send an automatic answer when eligible",
    "expected": "Direct replies are sent only when the configured quality threshold is met."
  },
  {
    "key": "agents.flag",
    "title": "Flag a wrong automatic reply",
    "expected": "The reply is marked as wrong for review.",
    "permission": true
  },
  {
    "key": "agents.undo",
    "title": "Undo a mistaken flag",
    "expected": "The reply is no longer marked wrong.",
    "permission": true
  },
  {
    "key": "agents.group",
    "title": "Look for related customer issues",
    "expected": "Only one search for the same problem is queued at a time.",
    "permission": true
  },
  {
    "key": "agents.exclude",
    "title": "Remove an unrelated ticket from a group",
    "expected": "Automatic regrouping respects the manual exclusion.",
    "permission": true
  },
  {
    "key": "agents.include",
    "title": "Confirm that a ticket belongs to a group",
    "expected": "The ticket rejoins the group on a colleague’s confirmation.",
    "permission": true
  },
  {
    "key": "agents.different",
    "title": "Decline a suggested match",
    "expected": "The candidate is dismissed without joining the group.",
    "permission": true
  },
  {
    "key": "agents.language",
    "title": "Choose a customer’s reply language",
    "expected": "The manually selected language is used for the response.",
    "permission": true
  },
  {
    "key": "agents.translate",
    "title": "Translate a customer message",
    "expected": "The team sees the translation alongside the original words.",
    "permission": true
  },
  {
    "key": "agents.renamedTitle",
    "title": "Translate a ticket title after it is renamed",
    "expected": "Whether the viewer or a colleague renamed it, translating the title shows the new title's translation, never the old one's."
  },
  {
    "key": "agents.reply",
    "title": "Translate a response before sending",
    "expected": "The writer receives a translated draft to review before sending.",
    "permission": true
  },
  {
    "key": "agents.explain",
    "title": "Read an agent’s output in another language",
    "expected": "The translated text is available again without replacing the original.",
    "permission": true
  },
  {
    "key": "agents.ack",
    "title": "Translate a customized acknowledgment",
    "expected": "The translated versions are available for review before saving. Only people who can change that channel’s settings can request the translations.",
    "permission": true
  },
  {
    "key": "agents.handover",
    "title": "Escalate a request for a person",
    "expected": "The customer’s request is handed over without sending an automatic answer."
  },
  {
    "key": "agents.review-draft",
    "title": "Use a draft in the reply editor",
    "expected": "The suggested text is handed to the editor for review without being sent."
  }
]
```
