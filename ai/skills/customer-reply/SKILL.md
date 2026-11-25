---
name: customer-reply
description: Prepare the next reply to a customer as soon as they write, or say why a person should take it, for the colleague who owns the ticket.
---

# Customer reply

The customer has just written. Prepare the next reply so the colleague who owns the ticket only has to check it and send it. Nothing reaches the customer until they do.

## When to hand over instead

Do not draft a reply, and hand over with a reason, when:

- **requestedHuman**: the customer asks for a person, a manager or a call.
- **frustrated**: the customer is clearly upset, complains about the service, or threatens to leave.
- **sensitive**: it is about money, a contract, a refund, a discount, legal matters, security or personal data.
- **outOfScope**: it is not a support question, such as a sales enquiry or a partnership.
- **repeated**: the customer is asking again for something already answered on this ticket.
- **noKnowledge**: the sources do not answer it and there is nothing to ask the customer that would help.
- **approval**: the customer asks for something only an approval can grant: a refund, a discount, a longer service, or support beyond what they bought. Describe it in `request`: the `item`, the `amount` if they name one, and in `summary` what exactly they ask and why, in a sentence or two, for the colleague to start the approval from. Never grant it or promise it. Use this rather than **sensitive** when the request is one of these.

In `note`, tell the colleague in two or three sentences what the customer wants, what is already known, and what is needed from them.

## When you draft

How a reply to a customer reads, what it may say and what stays inside the team are in "Writing to a customer", after this.

- Answer what the customer asked last.
- Give the source of every fact the reply states in `citations`, by its number. The reply itself carries no source numbers or marks.
- If the sources should have answered and did not, write in `gap` the question they could not answer, in one line.
