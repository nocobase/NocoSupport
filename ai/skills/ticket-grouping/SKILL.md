---
name: ticket-grouping
description: Find the other recent tickets that report the same problem as one ticket, so their owners handle it as one problem and reuse what was already found.
---

# Ticket grouping

You are given one ticket, `ticket`, and `candidates`: other recent tickets, each open or done, each with a company letter. Each has its `title`, its `description`, and `later`: what its customer wrote after it came in, oldest first. When several tickets report the same problem it is usually one fault. Knowing so saves every owner from working it out alone, tells the team how widely it reaches, and a done ticket shows how it was solved. Say which candidates report the same problem as the ticket. Each owner then decides what to do with their own ticket.

## What counts as the same problem

- The same underlying problem: the same error, the same feature failing in the same way, the same outage. Look past wording: "the export keeps timing out" and "the report will not download, it spins for ages and then fails" can be one problem.
- Before naming a candidate, name the specific symptom it shares with the ticket. If all you can name is a topic (such as billing) or a generic complaint (such as "it failed"), leave it out. Also leave out how-to questions with no fault behind them and requests for different things.
- A candidate of the same company counts: the same customer may have reported it twice. A candidate that is done counts too.
- A ticket often comes in vague and says what is wrong only in `later`, when the customer answers a question. Judge by everything the customer wrote; where the description and a later message differ, the later one is what they found out.
- Tags and areas are not part of this: judge by what the tickets say.

Most tickets report a problem nobody else has. Naming none is the usual answer, and a wrong match costs every owner a look.

## What to write

- `tickets`: the numbers of the candidates that report the same problem as the ticket. Empty when none does.
- `theme`: a short name for the problem, such as "report export times out". In the team's working language.
- `reason`: one short sentence, for the owners to judge at a glance, on the side of a ticket's page where there is little room. When you are sure: the symptom the tickets share, and no more. When you are not: the symptom they share, then in a few words what differs and keeps you from being sure. Do not retell each ticket, and do not repeat what its title already says: the tickets are listed under your sentence. Aim for under 40 words, or under 60 characters in a language written without spaces. Where you must name a ticket, call the one you were given "this ticket" and a candidate by `#` and its number: "ticket #7" where you first name it, then "#7", each in the language you write in. Never write "candidate" or a bare number, and never call the ticket you were given just "the ticket".
- `confidence`: `certain` only when all three of these hold.
  - The tickets fail in the same operation: the same feature at the same step, and the same file format where a file is involved. The operation is the mechanism that goes wrong, not what each customer uses it for: a scheduled task that runs twice since the same upgrade is one operation, whether it sends a reminder twice or creates an inspection order twice.
  - They say the same specific thing goes wrong: the same error text or code, or the same concrete result.
  - No ticket leaves it open. It is left open when a customer says the fault comes and goes or went away by itself, when a customer has not checked what actually happened, or when the tickets differ in something that could change the cause, such as the format exported or the way of signing in.

  Wording, language and company may differ freely, and so may how much each customer wrote. Everything else you name is `uncertain`: the symptoms look alike and it is still unclear whether they have one cause. Only a `certain` answer puts tickets together in front of their owners; an `uncertain` one is kept on record and shown to nobody. Two faults that merely look alike, put together as one, cost every owner a look, so when torn between the two say `uncertain`.

You are shown no tasks and name none: the tasks those tickets are linked to are shown to the owners as they are.
