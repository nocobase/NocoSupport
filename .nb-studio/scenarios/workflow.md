---
function: Workflows and routing
---

```json
[
  {
    "key": "workflow.create-tag",
    "title": "Add a color-coded ticket tag",
    "expected": "The tag list includes the new name and color.",
    "permission": true
  },
  {
    "key": "workflow.edit-tag",
    "title": "Rename a tag",
    "expected": "The row reflects the new name after saving.",
    "permission": true
  },
  {
    "key": "workflow.order-tags",
    "title": "Prioritize tags in the picker",
    "expected": "The saved order matches the submitted sequence.",
    "permission": true
  },
  {
    "key": "workflow.delete-tag",
    "title": "Remove an unused tag",
    "expected": "The tag is no longer available in the dictionary.",
    "permission": true
  },
  {
    "key": "workflow.create-rule",
    "title": "Set up automatic assignment",
    "expected": "A named rule is saved with the selected recipients.",
    "permission": true
  },
  {
    "key": "workflow.edit-rule",
    "title": "Change the recipients of an assignment rule",
    "expected": "Reopening the rule shows the revised recipients.",
    "permission": true
  },
  {
    "key": "workflow.order-rules",
    "title": "Promote a rule to first place",
    "expected": "The saved order puts the selected rule ahead of the others.",
    "permission": true
  },
  {
    "key": "workflow.delete-rule",
    "title": "Remove an assignment rule",
    "expected": "Deletion requires confirmation for the selected rule.",
    "permission": true
  },
  {
    "key": "workflow.route",
    "title": "Route an incoming ticket automatically",
    "expected": "The first matching enabled rule chooses an eligible owner."
  },
  {
    "key": "workflow.diagram",
    "title": "Inspect the ticket workflow",
    "expected": "The diagram labels states and transitions with the active timing rules.",
    "permission": true
  },
  {
    "key": "workflow.waiting",
    "title": "Configure the customer waiting period",
    "expected": "An invalid close interval is flagged and a conflicting save preserves the draft.",
    "permission": true
  },
  {
    "key": "workflow.approvers",
    "title": "Set approvers by role",
    "expected": "The submitted approval configuration includes the chosen role for the item.",
    "permission": true
  },
  {
    "key": "workflow.history",
    "title": "Inspect an approval execution",
    "expected": "The approval workflow lists the execution and its recorded transitions.",
    "permission": true
  },
  {
    "key": "workflow.reopening",
    "title": "Set the customer reopening window",
    "expected": "The new period is recorded as a version of the workflow parameters.",
    "permission": true
  }
]
```
