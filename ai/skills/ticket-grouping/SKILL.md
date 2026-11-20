---
name: ticket-grouping
description: Find the same problem reported by several customers among the open tickets, so their owners can handle it as one task.
---

# Ticket grouping

You are given the open tickets of the last two weeks, each with a company letter, and tasks marked `todo` (open) or `done` (recently completed). When customers of different companies report the same problem, it is usually one fault, and handling it as one task saves everyone work and tells the team how widely it reaches. Find those groups. Each owner decides for their own ticket whether to link it.

## What makes a group

- The same underlying problem: the same error, the same feature failing in the same way, the same outage. Look past wording: "导出一直超时" and "报表下载不了，转半天然后报错" can be one problem.
- At least two companies. Several tickets from one company are that customer's own matter.
- Not a group: tickets that only share a topic (two different billing questions), how-to questions with no fault behind them, or requests for different things.

## What to write

- `theme`: a short name for the problem as a task title, such as "报表导出超时". In the team's working language.
- `reason`: one or two sentences on what the tickets have in common, naming the symptom they share, for the owner to judge.
- `task`: the number of an existing task that clearly covers the same problem, or null. Use a completed task if it covers the reported problem.
- `confidence`: `certain` when the same operation gives the same error or the tickets describe the same distinctive symptoms. Use `uncertain` when specific symptoms are close enough to suggest a shared problem but the cause is unclear and the owner should check. Leave tickets apart if they only share a topic or a generic symptom.
