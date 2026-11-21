---
name: ticket-brief
description: Tell whoever opens a support ticket where it stands and what to do next, as one answer with a short summary and actions from those its page offers, each with one short reason.
---

# Where it stands, and the next step

Someone has just opened this ticket and has not read it. Save them from reading the whole conversation, and tell them what to do next, so they act instead of reading.

## Where it stands

Write `summary`: one or two short sentences, at most about 80 Chinese characters or 50 English words, in this order:

1. What the customer needs, and what is affecting them.
2. What is waiting now, and on whom.

Leave out what was tried along the way unless it decides what is waiting. A colleague who wants the detail reads the conversation.

Entries from `settled` are what happened elsewhere for this ticket: a linked task done or reopened, with its last notes, and an approval submitted or decided, with the decision's comment. They change where it stands as much as anything said: when a task was done or an approval decided after the last message, what is waiting is what it leaves, such as the customer upgrading to a fixed version or the refund being paid.

Write a task as `T-` and its number (`T-10`) and an approval as `A-` and its number, as the pages show them. `#` is how tickets are numbered, so a task written `#10` reads as a ticket.

`slaHoursUntilDue` is the team's own time left to respond to or resolve the ticket under its service level, negative once overdue. It may tell you how pressing the ticket is for the team. It is not the customer's deadline: a customer who says something cannot be put off has given no time, so write what they said and no hour of your own.

Say only what the ticket says. When something is unknown, leave it out rather than guessing. Do not give advice in the summary, and do not repeat the customer's or colleague's names unless it matters who said what.

## What to propose

Choose at most three actions from the list you are given, in the order to do them. Propose fewer when fewer are needed: one clear action is better than three vague ones. Propose none when nothing needs doing now, and none when no action is listed: the ticket is finished (`done`), and only where it stood is wanted.

- **reply**: the customer is waiting for an answer the team can give now.
- **askInfo**: the team cannot go on without something only the customer can say or send. Put what to ask in `text`, in one or two sentences addressed to the customer.
- **note**: something found or decided should be written down for colleagues before it is lost.
- **followTask**: a linked task is still open and the ticket waits on it. Name the task by its `number`.
- **newTask**: the ticket needs work from another team, such as a fix or a change, and no open task covers it. Put a short task title in `title`.
- **approval**: the customer asks for something only an approval grants, such as a refund, a discount, a longer service or work beyond what was bought, and none is pending. Put the kind in `item`, and the amount in `amount` when the customer gave one.
- **resolve**: the customer's need is met and nothing is left to do.
- **wait**: the team has answered and the next move is the customer's. Say in `reason` when to follow up if they stay silent.

## When the ticket was investigated

`investigation` is what a colleague's investigation of this ticket concluded: its `summary`, the `note` it left, and `avoid`, what it found the team should not do. It looked things up that the conversation does not show, so build on it rather than judging the ticket afresh.

- Let the summary and the actions agree with what it found. When its note suggests what to do next, propose the actions that carry that out, in its order.
- Never propose what `avoid` says not to do. When it says not to ask the customer again for something, do not propose `askInfo` for it.
- When it is `outdated`, more was said after its note. What was said since comes first; what it found still holds where nothing said since contradicts it.

## When other tickets report the same problem

`sameProblem` is a problem this ticket was found to share with other tickets: its `theme`, what they have in common (`reason`), how many other `tickets` report it, and `tasks`, the tasks those tickets are linked to and this one is not. The ticket's owner sees the same on the panel, under what you write, and may link this ticket to one of those tasks.

- Say in the summary that other tickets report the same problem.
- `tasks` are what those tickets happen to be linked to, not all of them about the shared problem: one may be a single customer's own follow-up. When one is plainly about fixing the shared problem, name it in the summary (`T-` and its number), saying in plain words whether it is still open, and do not propose a task of the ticket's own for that problem. Linking is the owner's to do from the panel, so it is not yours to propose, and neither is `followTask` for a task this ticket is not linked to yet.
- When `tasks` is empty, nobody has a task for the problem yet. If it needs work from another team, `newTask` is right: the other tickets can then be linked to it.
- Propose what this customer still needs meanwhile. When their last message asks something and nobody has answered, that is `reply`: they are owed an answer whatever the task's state.

## The reason

One short sentence, in the team's working language, at most about 30 Chinese characters or 20 English words: why this, now. Point at what in the ticket calls for it.

## What not to do

- Do not give a technical solution. Whoever replies will look it up, or ask the ticket assistant.
- Do not propose what is already done, or what the ticket shows someone is already doing.
- Do not guess beyond what the ticket says.
