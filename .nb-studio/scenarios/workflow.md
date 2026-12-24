---
function: Workflows and routing
---

```json
[
  {
    "key": "workflow.sort-tags",
    "title": "Find the most frequently used ticket tags",
    "expected": "The tag list shows ticket counts from highest to lowest."
  },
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
    "title": "Set up automatic assignment for multiple ticket sources",
    "expected": "The saved rule shows the chosen recipients and every selected ticket source, including selections of three or all sources.",
    "permission": true
  },
  {
    "key": "workflow.edit-rule",
    "title": "Change the sources and recipients of an assignment rule",
    "expected": "Reopening the rule shows the revised recipients and the complete set of sources after switching between three sources and all sources.",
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
    "key": "workflow.waiting",
    "title": "Configure the customer waiting period",
    "expected": "An invalid close interval is flagged and a conflicting save preserves the draft.",
    "permission": true
  },
  {
    "key": "workflow.reopening",
    "title": "Change the window for reopening tickets",
    "expected": "Ticket rules shows the saved reopening period after a reload.",
    "permission": true
  },
  {
    "key": "workflow.tag-conflict",
    "title": "Save the same tag name in two sessions",
    "expected": "Only one tag has the name and the other session reports that the name is taken."
  },
  {
    "key": "workflow.save-both",
    "title": "Update both ticket timing rules together",
    "expected": "After one save and reload, both the customer waiting intervals and the reopening period match the edits.",
    "permission": true
  },
  {
    "key": "workflow.legacy",
    "title": "Open ticket rules from a saved workflow link",
    "expected": "The old link opens Ticket rules at the requested timing section.",
    "permission": true
  },
  {
    "key": "workflow.disable",
    "title": "Pause an assignment rule",
    "expected": "After confirmation the rule is disabled and no longer assigns matching tickets.",
    "permission": true
  }
]
```
