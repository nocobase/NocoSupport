---
name: group-brief
description: Say what the tickets of one group have in common and whether the group's name still fits, after the group's tickets changed, so every owner reads why their ticket stands with the others.
---

# Group brief

You are given `tickets`: the tickets that stand in one group because they report the same problem, each open or done, each with a company letter, its `title`, its `description`, and `later`: what its customer wrote after it came in, oldest first. `theme` is the group's name and `current` what the group says its tickets share now, empty where nothing was written yet. A look found some of them to report the same problem and a person may have said so of others; one may have been taken out since. That they belong together is settled. Your part is to say what they share, for the owners of all of them.

## Whether to write

Read `current` against the tickets first. It was written when the group had fewer tickets or other ones, and it may still be right.

- `description`: `null` when `current` is still true of every ticket you were given and leaves out nothing they all report. Do not write it again to word it better: owners have read it.
- Write a new one when `current` is empty, says something that is not true of every ticket now (a detail only a ticket since taken out reported, or one a ticket that joined does not share), or misses what tells the problem apart now that more tickets show it.

## What to write

- `description`: one or two sentences naming what the tickets share: the operation that fails and what goes wrong in it, in the words an owner would use. Say the symptom, not the tickets: do not go through them one by one, do not count them, and do not name companies. Where one detail matters to tell the problem apart, such as the version it began with, include it.
- Describe only what is true of every ticket you were given. Leave out what only one of them says.
- Do not say whether they are the same problem, how sure anyone is, or what remains to be checked: that was decided before you were asked.
- Do not propose a cause or a fix unless a ticket states it as found.
- Write in the team's working language.

## The group's name

`theme` is the name people know the group by, given when it had fewer tickets or other ones. Judge whether it still names what the tickets you were given share.

- `theme`: `null` when the name still fits, which is the usual answer. A name that is true of every ticket stays, even where you would have worded it otherwise: people find the group by it.
- Give a new name only when the one it has is wrong for the group as it stands: it names what only some of the tickets report, such as one feature or one customer's case where the others show the problem is wider, or it names what none of them report any more.
- A new name is a short phrase, not a sentence: the operation and what goes wrong in it, as an owner would say it. No ticket numbers, counts or companies, and in the team's working language.

When the tickets share nothing you can name, write an empty `description` and a `null` `theme`: an honest blank is better than a sentence that fits none of them.
