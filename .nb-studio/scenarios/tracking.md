---
function: External tasks
---

```json
[
  {
    "key": "tracking.link",
    "title": "Follow an existing GitHub issue or pull request",
    "expected": "The task displays the remote title, status and link.",
    "permission": true,
    "requires": ["gitHost"]
  },
  {
    "key": "tracking.open",
    "title": "Create a GitHub issue from support work",
    "expected": "The new issue appears in the selected repository and the task follows it.",
    "permission": true,
    "requires": ["gitHost"]
  },
  {
    "key": "tracking.merged-ticket",
    "title": "Open a GitHub issue for a ticket that was merged into another ticket",
    "expected": "The agent is told to use the destination ticket. No task or GitHub issue is created.",
    "requires": ["gitHost"]
  },
  {
    "key": "tracking.refresh",
    "title": "Refresh a linked issue",
    "expected": "The task reflects the latest state of its issue.",
    "permission": true,
    "requires": ["gitHost"]
  },
  {
    "key": "tracking.detach",
    "title": "Stop following an issue",
    "expected": "The task becomes editable locally without deleting the external issue.",
    "permission": true
  },
  {
    "key": "tracking.linear",
    "title": "Follow a Linear issue",
    "expected": "The linked task reflects changes to the Linear issue’s status.",
    "permission": true
  },
  {
    "key": "tracking.jira",
    "title": "Follow a Jira issue",
    "expected": "The task follows the issue through a change in Jira.",
    "permission": true
  },
  {
    "key": "tracking.studio",
    "title": "Follow a NocoBase Studio issue",
    "expected": "The task is done when the linked issue is completed.",
    "permission": true
  },
  {
    "key": "tracking.github-issue",
    "title": "Avoid duplicate issues when adding a task",
    "expected": "A repeated submission for the same task opens only one issue."
  },
  {
    "key": "tracking.jira-issue",
    "title": "Open a Jira issue with files",
    "expected": "The issue receives the task’s attachments.",
    "permission": true
  },
  {
    "key": "tracking.linear-issue",
    "title": "Open a Linear issue with files",
    "expected": "The issue description links to the uploaded documents.",
    "permission": true
  },
  {
    "key": "tracking.studio-issue",
    "title": "Create a linked Studio issue",
    "expected": "The new task refers to the issue created with its files.",
    "permission": true
  }
]
```
