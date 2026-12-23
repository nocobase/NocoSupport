# Who handles a ticket

Read this before changing who may work on a ticket, its owner or its participants, or before writing a ticket's timeline outside `appendEntry`.

Every support agent handles every ticket: the `support-agent` permission set holds `support.tickets` `handle` on `allRecords` (seed `202611250100_support_agent_handle_all_tickets`). `support.ticketsInvolved`, the tickets a person owns or takes part in, stays declared for an administrator who narrows a set to it. Who may only read tickets still sees `can.handle` false and gets `TICKET_HANDLE_DENIED`.

A ticket's participants are who worked on it besides its owner, kept by `keepParticipants` in `appendEntry` (`server/support/tickets.ts`):

- A person's timeline entry on a ticket they do not own adds them as a participant, once. Entries that only say who owns or takes part in it (`assigned`, `ownerChanged`, `participantsChanged`) and the ticket's creation (`created`, whose colleague the ticket names already) are no work on it.
- An entry whose `changes` set `ownerId` takes the new owner out of the participants: an owner is the owner only.
- People may still be added or removed by hand through the ticket's `participantIds`.
- A ticket merged into another (`mergedIntoId`) gains no participants: merging it, and the closing the merge makes, are work on the ticket it went into.

Merging leaves the source's conversation where it was written: its messages, notes, files, tags, participants and what its agents wrote stay on it, and it is read there (`SupportMailService.merge`). The target gets a copy of the source's mail threads and Cc, so later mail on the source is taken to the target (`target`, which follows `mergedIntoId`) and the target can answer by mail; a chat thread follows `mergedIntoId` the same way. Such a message says where it was written (`changes` `repliedOnNumber`, shown as "Replied on #107"). The target's agents read the customer's words on tickets merged into it (`mergedInMessages` in `server/providers/support-agents/summary.ts`), a mail ticket's first mail once. A customer message on a merged ticket from the portal or the API is refused (`recordCustomerMessage`), and the portal says which ticket it went into (`mergedInto`).

A reply on the target goes back where the customer last wrote, and only there (`repliedVia`, used by `writeTicketEntry`): when their latest message came from a merged ticket, to its chat group if it had one, else to its mail under its number and subject; otherwise through the target's own channels. The ticket detail says which (`replyVia`); on a ticket others were merged into, the reply box lets a colleague pick the ticket whose channels it goes through (`replyThroughId`, kept with the reply): the one the customer last wrote on first, then this one, then the other merged tickets.

No agent works on a merged ticket: `insertRun` queues nothing for it and a run queued before the merge ends `skipped` (`ticketMerged`); its page keeps the last summary to read, without its buttons, common actions or same-problem card. The target's detail lists the tickets merged into it (`mergedFrom`), shown in its properties.

A merged ticket is read only. The update, claim and status routes, and linking a task to it answer `TICKET_MERGED`, and a business approval does not start on it (`error.ticketMerged`) (`ticketMerged` in `server/support/tickets.ts`); only a note may still be written on it. The task's ticket picker still offers it, with `mergedIntoNumber`, shown as merged and not to be chosen.

So any write that is work on a ticket goes through `appendEntry` with the person as `actorType: 'person'`, or it does not count.
