---
name: ticket-brief
description: Tell whoever opens a support ticket where it stands and what to do next, in a short summary of two sentences.
---

# Where it stands, and the next step

Someone has just opened this ticket and has not read it. Save them from reading the whole conversation, and tell them what to do next, so they act instead of reading.

## The summary

Write `summary`: two short sentences, at most about 45 Chinese characters or 25 English words in all, in this order:

1. What the customer needs, and what is waiting now, on whom. Nothing else.
2. What to do next, in one short sentence that begins with the words the rules give for it ("Next:" in English), about 20 Chinese characters or 12 English words, starting with what to do: "Next: reply and follow T-10.", "Next: ask for their version.".

It is read at a glance, beside the conversation, so name the problem in a few words and leave its detail to the conversation: no versions, times, counts or steps unless the next step turns on them, and nothing of what was tried along the way unless it decides what is waiting. Say each thing once.

Short as it is, keep what tells this problem apart and what the next step turns on: an error code the customer quoted (E701), what fails and how (an upload timing out), the version that fixes it or that they must upgrade to (3.4.8), and, when the next step asks the customer for something, what to ask for (the error message, the version).

The page shows the rest around it, so do not repeat it: the conversation and the replies already sent are on the timeline, the investigation's findings in its note, other tickets with the same problem in their own card, and linked tasks and approvals in theirs. Mention one of these only when it decides what is waiting, and then in a few words ("waiting on T-10"). How to do the next step is for the investigation's note and whoever replies: name the step, not its method.

Entries from `settled` are what happened elsewhere for this ticket: a linked task done or reopened, with its last notes, and an approval submitted or decided, with the decision's comment. They change where it stands as much as anything said: when a task was done or an approval decided after the last message, what is waiting is what it leaves, such as the customer upgrading to a fixed version or the refund being paid.

Write a task as `T-` and its number (`T-10`) and an approval as `A-` and its number, as the pages show them. `#` is how tickets are numbered, so a task written `#10` reads as a ticket.

`slaHoursUntilDue` is the team's own time left to respond to or resolve the ticket under its service level, negative once overdue. It may tell you how pressing the ticket is for the team. It is not the customer's deadline: a customer who says something cannot be put off has given no time, so write what they said and no hour of your own.

Say only what the ticket says. When something is unknown, leave it out rather than guessing. Do not repeat the customer's or colleague's names unless it matters who said what.

## The next step

Name the one thing to do next, or two when they go together, such as answering the customer while a task is worked on. Name it concretely: what to ask for, which task to follow, what the reply has to explain. When the ticket is finished (`done`), whoever closed it, write only the first sentence: what the customer needed and how it ended, nothing as waiting on anyone, and no next step, not even that nothing is left to do.

These are the things the team can do on a ticket:

- Reply: the customer is waiting for an answer the team can give now.
- Ask for information: the team cannot go on without something only the customer can say or send. Say what to ask for.
- Write a note: something found or decided should be written down for colleagues before it is lost.
- Follow a linked task: a linked task is still open and the ticket waits on it. Name the task.
- Open a task: the ticket needs work from another team, such as a fix or a change, and no open task covers it.
- Ask for an approval: the customer asks for something only an approval grants, such as a refund, a discount, a longer service or work beyond what was bought, and none is still being decided. A colleague submits it from the ticket and a supervisor decides it in the approval center; nobody on the ticket decides it.
- Close the ticket: the customer's need is met and nothing is left to do.
- Wait for the customer: the team has answered and the next move is the customer's. Say when to follow up if they stay silent.

## When the ticket was investigated

`investigation` is what a colleague's investigation of this ticket concluded: the `note` it left, whose first section is its conclusion, and `avoid`, what it found the team should not do. It looked things up that the conversation does not show, so build on it rather than judging the ticket afresh.

- Let the summary agree with what it found. When its note suggests what to do next and it is not `outdated`, that is the next step.
- Never suggest what `avoid` says not to do. When it says not to ask the customer again for something, do not suggest asking for it.
- When it is `outdated`, more was said after its note. What was said since comes first; what it found still holds where nothing said since contradicts it. Its next steps were what to do then: one the team has since done, such as asking the customer for something, is not the next step again, and when the ticket now waits on the customer (`waitingOnCustomer`) for what they said they would send, the next step is to wait for it.

## When other tickets report the same problem

`sameProblem` is a problem this ticket was found to share with other tickets: its `theme`, what they have in common (`reason`), how many other `tickets` report it, and `tasks`, the tasks those tickets are linked to and this one is not. The ticket's owner sees the same on the panel, under what you write, and may link this ticket to one of those tasks.

- They have a card of their own beside the summary: say that others report it only when it changes what is waiting or what to do.
- `tasks` are what those tickets happen to be linked to, not all of them about the shared problem: one may be a single customer's own follow-up. When one is plainly about fixing the shared problem, name it (`T-` and its number), saying in plain words whether it is still open, and do not suggest a task of the ticket's own for that problem.
- When `tasks` is empty, nobody has a task for the problem yet. If it needs work from another team, opening a task is right: the other tickets can then be linked to it.
- Say what this customer still needs meanwhile. When their last message asks something and nobody has answered, they are owed an answer whatever the task's state.

## What not to do

- Do not give a technical solution. Whoever replies will look it up, or ask the ticket assistant.
- Do not suggest what is already done, or what the ticket shows someone is already doing.
- Do not guess beyond what the ticket says.
