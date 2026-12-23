---
function: Web requests
---

```json
[
  {
    "key": "form.ack-language",
    "title": "Edit the web form acknowledgment in the interface language",
    "expected": "The editor opens the matching translation and preserves the text in other languages."
  },
  {
    "key": "form.open-row",
    "title": "Review a web request from its queue row",
    "expected": "Selecting the row opens the corresponding request with its sender and message."
  },
  {
    "key": "form.enable",
    "title": "Open the public request form",
    "expected": "A manager can enable the form only with a mailbox configured.",
    "permission": true
  },
  {
    "key": "form.submit",
    "title": "Request support with an unrecognized email address",
    "expected": "The submission waits in the request queue for identification."
  },
  {
    "key": "form.known",
    "title": "Request support as an existing contact",
    "expected": "The request produces exactly one ticket for the matched contact even when an agent converts it at the same time."
  },
  {
    "key": "form.accept",
    "title": "Create a ticket for a new sender",
    "expected": "The ticket is associated with the newly created contact.",
    "permission": true
  },
  {
    "key": "form.ignore",
    "title": "Set a request aside",
    "expected": "The request is set aside only after confirmation.",
    "permission": true
  },
  {
    "key": "form.restore",
    "title": "Reconsider a discarded request",
    "expected": "The request returns to the handling view.",
    "permission": true
  },
  {
    "key": "form.embed",
    "title": "A visitor sends a request through the form embedded on another site",
    "expected": "The form shows inside the other site's page, and a request sent from an email no contact has arrives in the request queue."
  },
  {
    "key": "form.frameProtected",
    "title": "Limit application embedding to approved sites",
    "expected": "With only self allowed, another site cannot display the sign-in page or portal but can still display the public web form."
  },
  {
    "key": "form.repeat",
    "title": "Send a support request while the first submission is still processing",
    "expected": "Repeated submissions produce a single request and one confirmation."
  },
  {
    "key": "form.uncertain",
    "title": "Recover a request after losing the response",
    "expected": "The form retains the message and warns about the unknown result before allowing another submission."
  },
  {
    "key": "form.default-embedding",
    "title": "Embed the application with default settings",
    "expected": "A page on another site displays the sign-in screen when no embedding restriction is configured."
  }
]
```
