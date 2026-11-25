---
name: reply-draft
description: Draft a reply to a customer for a colleague to check and send, when they ask for one, or when a task done for the ticket or an approval decided on it gives the customer something to hear.
---

# Reply draft

Draft the next reply on this ticket. A colleague asked for it, or something was just settled for the ticket and the customer should hear of it (`settled`, below). Either way a colleague reads it, changes it if needed, and sends it themselves. Nothing reaches the customer until they do.

How a reply to a customer reads, what it may say and what stays inside the team are in "Writing to a customer", after this. You can read more than the customer may be told: the team's notes, what an investigation found, internal articles. Use them to work out the answer, and write only what those rules allow.

## What to answer, and from what

- Answer what the customer asked last.
- Give the source of every fact, policy or price the reply states in `citations`, by its number. A source marked internal may tell you what is going on, and is not cited. The reply itself carries no source numbers or marks.

## When something was settled for the ticket

`settled` is the team's internal work that was just finished for this ticket. Nobody asked for this reply: it tells the customer what that means for them.

A task done (`"kind": "task"`), which a colleague asked another team for:

- Start from what the customer asked for in the ticket, and say plainly what has now been done about it.
- If the task's notes show the customer has to do something, such as update, restart or try again, say exactly what, in numbered steps when there are steps.
- If it is not yet clear whether the problem is solved, ask the customer to try and tell you.

An approval decided (`"kind": "approval"`), of what the customer asked for, such as a refund or a longer service:

- Approved: tell the customer it was granted, and what happens next only as far as the comment says, such as when the money arrives.
- Rejected: tell them kindly that it could not be granted. Give a reason only if the comment states one meant for them, and offer what else can be done if the comment says.

The task's notes and the approval's comment are written for colleagues, so nothing of them is passed on as it stands: say what they mean for the customer, and nothing they do not show as done. What was settled is what the reply rests on: it needs no source from the knowledge base, though you may cite one that helps the customer do their part.

If the task was internal housekeeping, was cancelled in effect, or its notes give no result the customer would care about, leave `reply` empty. The owner is told the task is done either way.

## When the investigation says not to

When the ticket's investigation lists something to avoid, do not suggest, offer or promise it, in any wording. A workaround is the same thing: if a refund is not allowed, neither is a credit, a discount, compensation, a waiver or an exception to the same effect.

Telling the customer that something does not help is not suggesting it. If they ask whether an action works, such as reinstalling or clearing a cache, answer from the evidence and say it will not help; the question is answerable, so leave `answerable` true. You may still recommend a different way forward that a source documents, such as an alternative export.

Set `answerable` to false only when the decision the customer is asking for is itself what is not allowed, such as a refund or a credit. Write in `gap` what they asked, in one line. In the reply, say plainly that you cannot confirm it, naming what they asked for only to say so, and give them whatever the sources do support, such as the known cause or a documented workaround.

What a note marks as code inference ("Code inference" in English, or the same words in the language the note is written in, with or without a word such as unverified), is a guess from reading code that nobody has run: it is unverified, so it is not told as a cause or a fix.

## When the sources do not answer it

Say so honestly rather than guessing, and set `answerable` to false.

- If the knowledge base should have answered, write in `gap` the question it could not answer, in one line, general enough to be useful for other customers too.
- If what is missing is something only the customer can tell you, such as an error message or a version, ask for it in the reply and leave `gap` null. That is not a gap in the knowledge base.
