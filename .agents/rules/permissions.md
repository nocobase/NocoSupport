# Permission declarations

Everything this application grants beyond pages is a `resource`: five business objects (`support.tickets`, `support.tasks`, `support.companies`, `support.contacts`, `support.companyServices`) and the administration items (`support.agent`, `support.mailboxes` and the like). The role editor builds itself from the declarations; there is no list in the client to keep in step. Business approvals are the approvals plugin's, with its own permissions (`approvalFlows.flows`, `approvalFlows.documents`) and the roles its package names (`.agents/rules/approvals.md`).

## Where they are

- The business objects are `ResourceDefinition`s in `server/support/resources.ts`, registered in `server/providers/support.ts`. The administration items are registered in `server/providers/support.ts` and `server/providers/support-mail.ts` with `surface: 'settings'`; the Connections plugin registers its own `connections`.
- Titles and descriptions are translation keys under `authz` in `client/locales/`, in every language: the role editor translates them in the browser. `tests/client/permission-resources.test.ts` checks the business objects' words and the pages `usedOn` names.
- A check is `actionAccess(id, action)` from `@nocobase/authorization/core`, or `{ resource: { type: 'resource', id }, action }`. Never `settings`, `composite` or `kb`: those are the forms of before 3.0.0-beta.11, and stored grants no longer hold them.

## Records

- A slot is named after the collection it governs, so `policies[collection]` is that collection's policy and a stored grant's scope keys are collection names.
- An action binds a slot once. A write binds the fields it writes, and what a row shows after it is written comes from `READ_BACK`: `authorizeAction` (`server/routes/support/shared.ts`) adds it within the write's own row scope. Give a new collection its entry there.
- Create binds no row scope for the object it creates. A grant that names one is refused as a whole, so a seed must not write it. It keeps the scopes of the other objects it reads, as Contacts' Create does for Companies.
- Declare every field a route filters, sorts or decides by, not only those it returns. A filter on an undeclared field answers 403 `FIELD_READ_FORBIDDEN`, for an administrator too, and an undeclared field is simply missing from a row that was read: `mergedIntoId` left out let a merged ticket be changed.
- An action has no default row scope: a role that chooses none reaches what the plugin's defaults say. Seeds and roles name `support.ticketsInvolved` and the like themselves.

## Stored grants

- `202612210001_convert_support_grants` converted roles, keys and rules once, with a journal table so it can be reversed. The connections plugin has its own.
- The permission seeds before `202612210002_convert_seeded_support_grants` still write the old form, being history. On a new installation they run after the migrations, and that seed converts what they wrote. A new seed writes `resource` grants.
- Code that reads `authorizationPermissionSets.grants` directly (`server/providers/support-im/ticket-handler.ts`) matches `type: 'resource'`.

## The static check

`pnpm nocobase authorization check` reports 30 findings here, all of two kinds and all intended: `ROUTE_SURFACE`, since the channel, pending mail, form request and agent pages stand in the business menu while their permissions are administration items, and `PAGE_SURFACE` for `settings.skills`, whose one page is also opened outside System settings. Splitting them would give administrators two switches for one thing. Anything else it reports is a mistake.
