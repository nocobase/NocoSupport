---
function: Personal workspace
---

```json
[
  {
    "key": "workspace.missing-record",
    "title": "Read a notification with a missing record reference",
    "expected": "The inbox explains that the linked record is unavailable instead of showing a loading placeholder indefinitely."
  },
  {
    "key": "workspace.title",
    "title": "Identify the workspace in a browser tab",
    "expected": "The tab shows NocoSupport by default or the configured application title."
  },
  {
    "key": "workspace.search",
    "title": "Find a record across the workspace",
    "expected": "Search returns matches across the record types available to the viewer.",
    "permission": true
  },
  {
    "key": "workspace.inbox",
    "title": "Read an inbox notification",
    "expected": "Opening the item marks it read.",
    "permission": true
  },
  {
    "key": "workspace.all-read",
    "title": "Clear unread notifications",
    "expected": "The inbox shows no remaining unread items for the current account.",
    "permission": true
  },
  {
    "key": "workspace.profile",
    "title": "Update a personal display name",
    "expected": "The saved name is visible on the account."
  },
  {
    "key": "workspace.key",
    "title": "Issue a personal API key",
    "expected": "A new personal key appears under the signed-in account.",
    "permission": true
  },
  {
    "key": "workspace.revoke",
    "title": "Revoke a personal API key",
    "expected": "The retired personal key no longer grants access.",
    "permission": true
  },
  {
    "key": "workspace.preferences",
    "title": "Change personal notification preferences",
    "expected": "The saved delivery choice remains selected on return."
  },
  {
    "key": "workspace.unread",
    "title": "Keep an inbox message for later",
    "expected": "Marking a read message unread restores its unread indicator and increases the count.",
    "permission": true
  },
  {
    "key": "workspace.remove-message",
    "title": "Remove a personal inbox message",
    "expected": "The message disappears from the current user’s inbox after reload.",
    "permission": true
  },
  {
    "key": "workspace.rotate-key",
    "title": "Replace a personal API key",
    "expected": "The replacement is shown once and the previous key is retired.",
    "permission": true
  }
]
```
