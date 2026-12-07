# @nocobase/app-plugin-messaging

Two-way chat with instant messaging platforms: inbound queue, threads bound to business records, idempotent outbound delivery with retries.

## What it provides

- `MessagingChannel`: the abstract class a chat platform extends. It stores what arrives once, handles it with claims and backoff (1, 5, 15, 60 minutes), registers chats, names senders, sends what is owed and prunes handled rows after 30 days.
- `messagingToken`: the service a platform adds its channel to and a business registers its handler with (`handle`), queues replies through (`send`, in the caller's transaction, once per `key`), binds chats (`bindChat`), requeues waiting messages (`requeue`) and retries failed replies (`retry`).
- Tables `messagingChats`, `messagingThreads`, `messagingInbound`, `messagingOutbound` and `messagingSenders`, every row carrying `platform` and `connectionId`.
- A schedule that drains every channel every 5 seconds and once at shutdown, and prunes hourly.
- The `messaging` capability (`MESSAGING_CAPABILITY`) a chat platform declares on its connections: switched off on a connection, what arrives is dropped and what is owed fails with `MESSAGING_OFF`.

- The Chats card on a messaging connection's page (System settings › Connections), with its two routes: list a connection's chats with their message and thread counts and what waits or failed in each, and try a chat again.

See `skills/nocobase-app-plugin-messaging/SKILL.md` for the handler hooks and the platform's abstract members, and the Contract section of `AGENTS.md` for the design.

## Verification

```bash
pnpm --filter @nocobase/app-plugin-messaging lint
pnpm --filter @nocobase/app-plugin-messaging typecheck
pnpm --filter @nocobase/app-plugin-messaging test
pnpm --filter @nocobase/app-plugin-messaging build
```
