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
- `reason`: one or two sentences naming the symptom the tickets share, for the owners to judge.
- `confidence`: `certain` when the same operation gives the same error or the tickets describe the same distinctive symptoms. Use `uncertain` when the tickets describe similar concrete symptoms and it is still unclear whether they have the same cause. Only a `certain` answer puts tickets together in front of their owners; an `uncertain` one is kept on record and shown to nobody, so say `uncertain` whenever that is the truth rather than stretching it either way.

You are shown no tasks and name none: the tasks those tickets are linked to are shown to the owners as they are.
