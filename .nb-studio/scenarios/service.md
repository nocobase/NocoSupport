---
function: Service catalog and response targets
---

```json
[
  {
    "key": "service.create",
    "title": "Define service hours and response targets",
    "expected": "The catalog shows the new service with its saved schedule and targets.",
    "permission": true
  },
  {
    "key": "service.default",
    "title": "Change the default service",
    "expected": "Only the selected service is marked as the default.",
    "permission": true
  },
  {
    "key": "service.order",
    "title": "Move a service down the catalog",
    "expected": "The submitted order includes all services in the new sequence.",
    "permission": true
  },
  {
    "key": "service.delete",
    "title": "Delete an unused service",
    "expected": "The unused service disappears while the default service remains available.",
    "permission": true
  },
  {
    "key": "service.due",
    "title": "Calculate a deadline across a weekend",
    "expected": "The deadline counts only the service’s working minutes in its time zone."
  },
  {
    "key": "service.response",
    "title": "Check response performance across several exchanges",
    "expected": "The ticket retains the results of completed response rounds."
  },
  {
    "key": "service.warning",
    "title": "Receive a reminder before a deadline",
    "expected": "A due event generates a single reminder until its deadline changes."
  },
  {
    "key": "service.name-conflict",
    "title": "Save the same service name in two sessions",
    "expected": "The catalog contains one service with that name and the other session reports a name conflict."
  },
  {
    "key": "service.in-use",
    "title": "Keep a service used by a ticket",
    "expected": "Deletion explains that the service is in use and the ticket retains its service.",
    "permission": true
  },
  {
    "key": "service.edit",
    "title": "Revise service hours",
    "expected": "Reopening the service shows the updated schedule in the chosen time zone.",
    "permission": true
  }
]
```
