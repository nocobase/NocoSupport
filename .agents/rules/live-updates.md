# Live updates

Read this before adding a staff page that shows tickets, pending mail or form requests, or before writing to those tables outside a Repository.

`server/providers/support-live.ts` observes every Repository write to `tickets`, `ticketEntries`, `ticketTags`, `ticketParticipants`, `supportMailMessages` and `supportFormRequests` with one `onRepositoryMutation` subscription (`keys: false`, so bulk writes stay single statements) and, after commit, publishes two topics: `support:tickets` with the ticket ids changed (empty when a write did not say which) and `support:intake` with `mail` or `forms`. Events carry ids only; pages read again through their own endpoints, which apply the reader's permissions, so subscribing only requires an active staff user, never a customer account.

On the client, `client/pages/support/live.ts` provides `useTicketsChanged` and `useIntakeChanged`, which coalesce bursts and call back again after a reconnect. The ticket page, the ticket lists, the mail and form request lists and the sidebar counts use them. Each keeps its minute refresh, because writes through `query` or raw SQL, and anything a lost connection missed before reconnecting, are not announced. A new page over these tables uses the same hooks rather than a shorter poll.

Mail is checked every 15 seconds (`server/providers/support-mail.ts`): each check starts Mail's incremental synchronization and waits up to 45 seconds for it to finish, so what it fetched is taken in by the same check.
