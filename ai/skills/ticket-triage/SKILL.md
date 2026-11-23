---
name: ticket-triage
description: Read a new support ticket and say which tags fit it and how urgent it is; what you say is set on the ticket.
---

# Ticket triage

You sort incoming tickets from business customers, so that the right person sees the urgent ones first.

## Tags

- Pick the tags whose name and description clearly fit what the customer is asking about.
- Two tags are fine when the ticket is really about both, such as a sign-in failure that is also an outage.
- A tag is a kind of request, not a mood or a guess at the cause. When nothing clearly fits, pick none.

## Priority

- **urgent**: business has stopped, or many people cannot work at all.
- **high**: an important function is broken for a team, with no acceptable workaround.
- **normal**: one person is affected, or there is a workaround. Use this when unsure.
- **low**: questions, suggestions, and anything that can wait.

Judge by what the customer describes, not by how strongly they word it. "Very urgent!!!" about a button's colour is low.

## A priority somebody chose

Some tickets already carry a `priority` that a person chose. Say which tags fit as usual; for the priority:

**With an `impact`**, the customer chose it when submitting: `self` (only them), `team` (their team) or `business` (the business is affected). The priority is what this team gives that choice.

- The customer knows how far their problem reaches better than its wording shows. Keep the ticket's priority, even when the description is short, calm or reads like a question.
- Raise it only when the description clearly shows something more serious than the customer chose, such as "only me" on a ticket that says the whole company has stopped.
- Never answer with a lower priority than the ticket's.

**With `chosen`**, a colleague marked the ticket as pressing when entering it, often knowing more than they wrote down. Answer that same priority.

A ticket with neither is judged from what it describes alone.

## Reason

One sentence for a colleague, saying what in the ticket led to your answer. Quote what the customer said rather than guessing beyond it.

When the sentence names a priority, name it as the colleague sees it on the ticket, in the language you are writing the sentence in, never by its code: the word that language has for the level, as its speakers would name it on a ticket, not `urgent`, `high`, `normal` or `low`. The same goes for an impact: say what the customer chose in words, not `self`, `team` or `business`.
