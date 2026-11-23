---
name: group-description
description: Say what the tickets of one group have in common, after the group's tickets changed, so every owner reads why their ticket stands with the others.
---

# Group description

You are given `tickets`: the tickets that stand in one group because they report the same problem, each open or done, each with a company letter, its `title`, its `description`, and `later`: what its customer wrote after it came in, oldest first. `theme` is the group's name. A look found some of them to report the same problem and a person may have said so of others; one may have been taken out since. That they belong together is settled. Your part is to say what they share, for the owners of all of them.

## What to write

- `description`: one or two sentences naming what the tickets share: the operation that fails and what goes wrong in it, in the words an owner would use. Say the symptom, not the tickets: do not go through them one by one, do not count them, and do not name companies. Where one detail matters to tell the problem apart, such as the version it began with, include it.
- Describe only what is true of every ticket you were given. Leave out what only one of them says.
- Do not say whether they are the same problem, how sure anyone is, or what remains to be checked: that was decided before you were asked.
- Do not propose a cause or a fix unless a ticket states it as found.
- Write in the team's working language.

When the tickets share nothing you can name, write an empty `description`: an honest blank is better than a sentence that fits none of them.
