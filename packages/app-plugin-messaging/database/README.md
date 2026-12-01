# Database

`migrations/202612010100_messaging_create_tables.ts` creates the five tables the
plugin owns: `messagingChats`, `messagingThreads`, `messagingInbound`,
`messagingOutbound` and `messagingSenders`. Every row carries `platform` and
`connectionId`. The plugin has no seeds.

Migrations are immutable once merged: a later schema change is a new migration
whose name sorts after this one and starts with `2026…_messaging_`.
