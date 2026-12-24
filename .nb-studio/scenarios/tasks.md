---
function: Tasks
---

```json
[
  {
    "key": "tasks.create",
    "title": "Create a task from a ticket",
    "expected": "The assigned task refers back to the originating ticket.",
    "permission": true
  },
  {
    "key": "tasks.merged-ticket",
    "title": "Create a task for a ticket that was merged into another ticket",
    "expected": "The agent is told to use the destination ticket. No task is created or linked to any selected ticket."
  },
  {
    "key": "tasks.standalone",
    "title": "Add an independent task to the work queue",
    "expected": "The new task appears in the list, ready for follow-up.",
    "permission": true
  },
  {
    "key": "tasks.find",
    "title": "Find overdue work",
    "expected": "The overdue filter excludes tasks with future deadlines or no due date."
  },
  {
    "key": "tasks.edit",
    "title": "Rename a task",
    "expected": "The saved title replaces the previous title in the task view.",
    "permission": true
  },
  {
    "key": "tasks.handle-own",
    "title": "Complete an assigned task",
    "expected": "The owner can mark the task done. An unrelated agent cannot change its status.",
    "permission": true
  },
  {
    "key": "tasks.ticket-participation",
    "title": "Work on a task linked to another agent’s ticket",
    "expected": "The colleague who completes or reopens the task appears once as a participant on each linked ticket they do not own.",
    "permission": true
  },
  {
    "key": "tasks.reopen",
    "title": "Reopen a completed task",
    "expected": "Each linked ticket records that work has reopened. An agent who neither owns nor created the task cannot reopen it.",
    "permission": true
  },
  {
    "key": "tasks.link",
    "title": "Associate an existing task with a ticket",
    "expected": "The task and ticket refer to one another.",
    "permission": true
  },
  {
    "key": "tasks.unlink",
    "title": "Detach a task from a ticket",
    "expected": "The task no longer lists the ticket as linked.",
    "permission": true
  },
  {
    "key": "tasks.note",
    "title": "Mention a colleague in a task note",
    "expected": "Each mentioned colleague receives one inbox item about the comment. An agent who neither owns nor created the task cannot add a note.",
    "permission": true
  },
  {
    "key": "tasks.delete",
    "title": "Remove a task that is no longer needed",
    "expected": "A supervisor can delete the task while the ticket retains its title in history. Agents have no delete action.",
    "permission": true
  },
  {
    "key": "tasks.multi",
    "title": "Attach existing tasks to a ticket",
    "expected": "The selection retains rejected tasks with an explanation while accepted tasks are linked.",
    "permission": true
  },
  {
    "key": "tasks.quick-invalid",
    "title": "Correct an invalid task in the quick entry form",
    "expected": "A regular task shows a task creation error without asking for an issue link."
  },
  {
    "key": "tasks.follow-invalid",
    "title": "Correct an invalid issue link in the quick entry form",
    "expected": "The message asks for a valid issue link."
  }
]
```
