# Who handles a ticket

Read this before changing who may work on a ticket, its owner or its participants, or before writing a ticket's timeline outside `appendEntry`.

Every support agent handles every ticket: the `support-agent` permission set holds `support.tickets` `handle` on `allRecords` (seed `202611250100_support_agent_handle_all_tickets`). `support.ticketsInvolved`, the tickets a person owns or takes part in, stays declared for an administrator who narrows a set to it. Who may only read tickets still sees `can.handle` false and gets `TICKET_HANDLE_DENIED`.

A ticket's participants are who worked on it besides its owner, kept by `keepParticipants` in `appendEntry` (`server/support/tickets.ts`):

- A person's timeline entry on a ticket they do not own adds them as a participant, once. Entries that only say who owns or takes part in it (`assigned`, `ownerChanged`, `participantsChanged`) and the ticket's creation (`created`, whose colleague the ticket names already) are no work on it.
- An entry whose `changes` set `ownerId` takes the new owner out of the participants: an owner is the owner only.
- People may still be added or removed by hand through the ticket's `participantIds`.

So any write that is work on a ticket goes through `appendEntry` with the person as `actorType: 'person'`, or it does not count.
