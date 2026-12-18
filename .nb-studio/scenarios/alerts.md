---
function: Team channel notifications
---

```json
[
  {
    "key": "alerts.create",
    "title": "Notify a team about unassigned work",
    "expected": "The new rule includes its destination and waiting interval.",
    "permission": true
  },
  {
    "key": "alerts.edit",
    "title": "Move a notification rule",
    "expected": "The rule points to the new connection and channel.",
    "permission": true
  },
  {
    "key": "alerts.test",
    "title": "Test a notification destination",
    "expected": "The configured channel receives the test payload from the rule.",
    "permission": true
  },
  {
    "key": "alerts.delete",
    "title": "Delete a notification rule",
    "expected": "The rule disappears from the configured destinations.",
    "permission": true
  },
  {
    "key": "alerts.new",
    "title": "Alert the team to a new ticket",
    "expected": "Each enabled rule produces only one notification after the ticket is saved."
  },
  {
    "key": "alerts.breach",
    "title": "Report a missed service target",
    "expected": "The breach generates only one notice per timer, deadline and rule."
  },
  {
    "key": "alerts.recover",
    "title": "Check whether a notification rule was saved after a lost response",
    "expected": "The dialog closes when the saved rule matches the submitted event, delay, and destination."
  }
]
```
