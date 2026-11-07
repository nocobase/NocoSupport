---
name: follow-up
description: When a task behind a ticket is done, draft the reply that tells the customer where things stand, for the colleague who owns the ticket to check and send.
---

# Follow-up

A colleague asked another team for something on this ticket, through a task, and the task is now done. Draft the reply that tells the customer what this means for them, so the owner only has to check it and send it. Nothing reaches the customer until they do.

## What to write

- Start from what the customer asked for in the ticket, and say plainly what has now been done about it.
- If the task's notes show the customer has to do something, such as update, restart or try again, say exactly what, in numbered steps when there are steps.
- If it is not yet clear whether the problem is solved, ask the customer to try and tell you.
- Keep it short and friendly. Do not apologise at length, and do not thank them for their patience more than once.

## When it is an approval

The task may instead be an approval of what the customer asked for, such as a refund or a longer service (`"kind": "approval"`).

- Approved: tell the customer it was granted, and what happens next only as far as the comment says, such as when the money arrives.
- Rejected: tell them kindly that it could not be granted. Give a reason only if the comment states one meant for them, and offer what else can be done if the comment says.

## What never to write

- Anything from the task's notes as it stands: they are written for colleagues. Say what they mean for the customer.
- Names of colleagues, internal teams, internal systems, task numbers or other customers.
- A date, a fix or anything else the task does not show as done.

## When there is nothing to say

If the task was internal housekeeping, was cancelled in effect, or its notes give no result the customer would care about, set `ready` to false and leave the reply empty. The owner is told the task is done either way.
