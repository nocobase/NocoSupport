---
function: Customer portal
---

```json
[
  {
    "key": "portal.access",
    "title": "Enable a contact’s portal account",
    "expected": "A one-time password lets the contact sign in as a customer without staff access.",
    "permission": true
  },
  {
    "key": "portal.reset",
    "title": "Reset a contact’s portal password",
    "expected": "The prior session stops working after the password reset.",
    "permission": true
  },
  {
    "key": "portal.disable",
    "title": "Disable portal access for a departing contact",
    "expected": "The contact’s existing portal session can no longer open tickets.",
    "permission": true
  },
  {
    "key": "portal.own-tickets",
    "title": "Read personal tickets at a company with sharing off",
    "expected": "The customer sees their own conversation without notes and cannot open a colleague’s ticket.",
    "permission": true
  },
  {
    "key": "portal.shared-tickets",
    "title": "Read a colleague’s ticket when sharing is enabled",
    "expected": "The company list includes the colleague’s conversation and excludes tickets from other companies.",
    "permission": true
  },
  {
    "key": "portal.staff-pages",
    "title": "Return to the portal from a staff address",
    "expected": "A customer is redirected away from staff pages while staff retain their workspace.",
    "permission": true
  },
  {
    "key": "portal.submit",
    "title": "Submit a support request with business impact",
    "expected": "The customer receives a ticket number and staff see the priority mapped to the selected impact.",
    "permission": true
  },
  {
    "key": "portal.reply",
    "title": "Provide information requested by support",
    "expected": "The follow-up appears in the ticket conversation for support to read."
  },
  {
    "key": "portal.upload",
    "title": "Send a file without text",
    "expected": "Only the remaining attachment is included in the customer’s message."
  },
  {
    "key": "portal.resolve",
    "title": "Confirm that an issue is resolved",
    "expected": "The ticket is marked resolved in the customer’s view."
  },
  {
    "key": "portal.read",
    "title": "Read an unread support reply",
    "expected": "Opening the ticket clears the customer’s unread marker."
  },
  {
    "key": "portal.account",
    "title": "Review the company’s current services",
    "expected": "The portal overview shows the company’s unexpired services.",
    "permission": true
  },
  {
    "key": "portal.switch",
    "title": "Suspend portal access for all customers",
    "expected": "Customers lose access while the portal is off and regain their existing records when it reopens.",
    "permission": true
  }
]
```
