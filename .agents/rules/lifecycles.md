# Lifecycles: versions and parameters

Read this before changing a definition in `server/lifecycles/`, what its parameters are, or anything that reads or saves them. The framework's own pages are [versions of a process](../skills/nocobase-app-development/references/lifecycle-versions.md) and [parameter contracts and snapshots](../skills/nocobase-app-development/references/lifecycle-parameters.md); this file says how this application stands on them.

## Identity

Tickets, tasks and approvals each have one definition, version 1, whose `key` is its name. A record names the definition that created it in `lifecycleDefinition` (`definitionField`), written by the runtime only: no form, update endpoint or `set` writes it. A version already on `main` is frozen: a change to its behaviour is a new definition beside it, with the same key and the next version, as the framework's page describes. Titles and translations are edited in place.

## A record keeps the parameters it was created with

`runtime.create()` freezes the definition's parameters with the record. Every later read for that record (a transition's `parameters`, `runtime.resolveParameters` with the record) answers those values, whatever was saved since. A change of a setting therefore reaches records created afterwards only, and the settings copy says so.

- Tickets freeze the reopening period and the three waiting-for-the-customer values; approvals freeze each item's approvers, drafts included. Tasks have no parameters.
- Code outside a transition follows the same rule. The reminder sweep reads each waiting ticket's own values (`ticketParametersOf` in `server/support/presets.ts`); a draft approval is edited and submitted against its own approvers (`approverOptions` with `approvalId`, `configuredApprovers` with `selections`). `ticketParameters()` and `configuredApprovers` without `selections` answer the settings as they are now, which is right only where there is no record yet: a preview, or the settings page.
- Reading a record's frozen values inside a transaction must pass the transaction (`presetParameters.frozen`'s third argument): a read beside it waits on it, and on SQLite never returns.
- A record without its parameters cannot be read at all (`PARAMETER_SNAPSHOT_MISSING`). Create every ticket and approval through the runtime, seeds, imports and the demo dataset included; `202611230200_freeze_lifecycle_parameters` supplemented the records older than this rule.

## Saved settings are one revision per definition

The store keeps one revision holding every group, under the definition's name. The settings pages still show and save one group at a time: `server/support/lifecycle-parameters.ts` reads a group's fields out of the definition's revision (`groupValues`) and saves a group by writing the whole revision with the other groups as they stand (`saveGroup`). The revision a page sends back is the definition's, so a save of another group since it was read conflicts too; the pages reload after a save. Never read or save under a group's own key: what was saved that way before the upgrade stays in the tables and is no longer read.

## Triggers

A definition with parameters and a trigger needs `dueAtField`: tickets have `lifecycleDueAt`, indexed with `status`, which the runtime writes as a ticket enters a state (the time entered plus the trigger's `after`, from the ticket's own parameters). The sweep reads that field, not `statusChangedAt`. A test that moves `statusChangedAt` back to make a ticket due must move `lifecycleDueAt` with it (`waited` in `tests/server/support-presets.test.ts`).

## Tests

`createLifecycleTestKit(...).create()` inserts a record without parameters, which a definition with settings then refuses to read. Use `await kit.start(...)`, which creates through the runtime; the record's history then begins with `$create`.
