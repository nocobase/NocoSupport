---
function: Companies and contacts
---

```json
[
  {
    "key": "customers.revenue-default",
    "title": "Enter annual revenue for the first time",
    "expected": "Both company forms initially show CNY in Chinese and USD in other interface languages."
  },
  {
    "key": "customers.revenue-choice",
    "title": "Change the currency of annual revenue",
    "expected": "Reopening the revenue editor shows the currency chosen when saving the amount."
  },
  {
    "key": "customers.region-order",
    "title": "Read a company’s location in the interface language",
    "expected": "Chinese lists the country first and the city last. Other languages list the city first and the country last."
  },
  {
    "key": "customers.filter-focus",
    "title": "Resume filtering companies or contacts with the keyboard",
    "expected": "After clearing an empty search or deleting a record, keyboard focus returns to the Filters button."
  },
  {
    "key": "customers.company",
    "title": "Add a company with a short name",
    "expected": "Searching by short name finds the saved company.",
    "permission": true
  },
  {
    "key": "customers.update",
    "title": "Update company details without losing a newer edit",
    "expected": "The latest saved details survive a conflicting edit.",
    "permission": true
  },
  {
    "key": "customers.rename-legacy",
    "title": "Rename a company with a province saved as free text",
    "expected": "The company shows the new name and retains the original province text."
  },
  {
    "key": "customers.linkedin",
    "title": "Set a company’s LinkedIn page",
    "expected": "The page is saved as https://www.linkedin.com/company/<name> and opens from the card; an address with another scheme, a user name before the host, or one too long once saved is refused with an invalid LinkedIn message."
  },
  {
    "key": "customers.linkedin-legacy",
    "title": "View a company whose LinkedIn was saved with another scheme",
    "expected": "The card shows the saved address as plain text, exactly as written, with nothing to click in the card or while editing it."
  },
  {
    "key": "customers.logo",
    "title": "Replace a company logo",
    "expected": "The company returns the replacement image.",
    "permission": true
  },
  {
    "key": "customers.clear-logo",
    "title": "Remove a company logo",
    "expected": "The previous image is no longer available on the company.",
    "permission": true
  },
  {
    "key": "customers.attach",
    "title": "Store a document on a company",
    "expected": "The document is available through the company’s files.",
    "permission": true
  },
  {
    "key": "customers.remove-file",
    "title": "Remove an obsolete company document",
    "expected": "The deleted file no longer appears among company files.",
    "permission": true
  },
  {
    "key": "customers.company-delete",
    "title": "Delete an unused company",
    "expected": "Deleting an unused company as a supervisor removes its logo and documents from storage. An in-use company keeps its files, and an agent has no delete action.",
    "permission": true
  },
  {
    "key": "customers.contact",
    "title": "Add a contact from the contact list",
    "expected": "The saved contact belongs to the selected company and the list remains open.",
    "permission": true
  },
  {
    "key": "customers.primary",
    "title": "Change a company’s primary contact",
    "expected": "The newly selected contact is the only primary contact.",
    "permission": true
  },
  {
    "key": "customers.contact-delete",
    "title": "Delete an unused contact",
    "expected": "A supervisor can remove an unused contact. A contact with tickets remains listed and an agent has no delete action.",
    "permission": true
  },
  {
    "key": "customers.company-service",
    "title": "Give a company a service",
    "expected": "The supervisor can add a service to the company’s terms. Agents may read the terms without changing them.",
    "permission": true
  },
  {
    "key": "customers.terms",
    "title": "Adjust a company’s service dates",
    "expected": "The revised period is shown on the company’s Services tab.",
    "permission": true
  },
  {
    "key": "customers.remove-service",
    "title": "Remove an unused service from a company",
    "expected": "The service disappears from this company while remaining in the catalog.",
    "permission": true
  },
  {
    "key": "customers.tickets",
    "title": "Review a contact’s tickets",
    "expected": "The contact opens on the ticket list with a link to the company. Staff without ticket viewing permission see the contact without its tickets.",
    "permission": true
  },
  {
    "key": "customers.revenue-currency",
    "title": "Keep a currency assigned to annual revenue",
    "expected": "Clearing the currency alone is rejected and the saved amount and currency remain unchanged."
  },
  {
    "key": "customers.country-state",
    "title": "Change the country on a company with a saved state",
    "expected": "The company keeps its original location if the saved state does not belong to the new country."
  },
  {
    "key": "customers.email-conflict",
    "title": "Save two contacts with the same email at one company",
    "expected": "Only one contact has the email and the other edit shows that the email is already in use."
  }
]
```
