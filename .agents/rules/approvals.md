# Business approvals

Read this before changing how a ticket's request is approved: the approval package, its hooks, the functions they call, or what a ticket shows of its approvals.

Since 2026-12-22 business approvals are the approvals plugin's (`@nocobase/app-plugin-approvals`). The application's own approvals (its tables `approvals`, `approvalItems`, `approvalComments`, `approvalActivities`, and its lifecycle definition) were removed at the user's request, their tables and records dropped without conversion. The look of its pages came back over the plugin on 2026-12-23, also at the user's request (see [Pages](#pages)). `@nocobase/lifecycle` stays: tickets and tasks still use it, and so does the plugin.

## The package

One approval, `support-request`, lives in `approvals/support-request/` as repository-managed files: `approval.json`, `model.json`, `flow.json`, `permissions.json`, `locales/` (all twelve languages), `hooks/`, `lib/` and `tests/`. Change it there, never in the designer: Definition editing online needs the Professional edition, and startup imports a changed package as a new version, which the application then uses (see below).

- Fields: the item asked for (refund, discount, longer service, support beyond what was bought, other), an amount, a description and attachments; the ticket's number and title are read-only, filled at start.
- Who starts: support agents and supervisors (roles `support-agent`, `support-supervisor`). Who decides: one step, any one supervisor (`support-supervisor`), who may approve, reject (with a comment) or return it to the applicant. The applicant may withdraw it until someone acts. With nobody to decide, starting fails (`onEmpty: fail`). This is what the plugin's Community edition supports: no approver picked by the applicant, and none set per item, both of which the old approvals had.
- Check and test it with `pnpm nocobase approvals check approvals/support-request --offline --json` and `pnpm nocobase approvals test approvals/support-request --json`; every rule of the flow has a case in `tests/`.

## Linked to a ticket

Every document belongs to one ticket through its `refKey`, `ticket:<number>` (`server/support/approval-ref.ts`). The number, not the id: the plugin shows a reference, and finds documents by it, only when it reads as `<prefix>:<digits>`, and drops one any text field repeats; so the document keeps the ticket's number as an integer field. The application's form creates the document with that `refKey` through the plugin's API, and the ticket cannot be changed afterwards. The plugin's own start page has no way to set one, so a document started without a ticket is refused when submitted (`error.noTicket`).

Who may name a ticket is checked before the plugin's transaction, in the ejected create route (`server/overrides/@nocobase/app-plugin-approvals/routes/center/create-document.ts`, `assertApprovalTicket`): the creator must be able to handle the ticket (`TICKET_NOT_FOUND`), as submitting one makes them its participant, which must not be merged (`TICKET_MERGED`). Not in a hook: hooks run inside the approval's transaction, and on SQLite reading the grants there waits for the one connection the transaction holds until the hook's time runs out. The create route is the only one that sets a `refKey`. A returned approval is resubmitted with the round that came back (`returnedRun` of `GET /approvals/:approvalId`): the plugin refuses a second return without it (`DOCUMENT_CHANGED`).

The hooks call two functions registered by `server/providers/approvals.ts` through `approvalFunctionsToken`, which read and write only on the approval's transaction:

- `support.approvalTicket` (`beforeStart`): the ticket's number and title, kept on the document; the start is refused when there is no ticket (`error.noTicket`, `error.ticketGone`) or it was merged since the draft was saved (`error.ticketMerged`).
- `support.recordApproval` (`afterStart`, `node.supervisor.afterAct`, `afterEnd` for a withdrawal or termination): writes the timeline entry on the ticket through `appendEntry`, so whoever acted becomes a participant and the ticket moves up its lists. The actions keep their old names (`approvalSubmitted`, `approvalApproved`, `approvalRejected`, `approvalWithdrawn`), and the changes carry `approvalId` and `approvalNumber` (both the document's id), `approvalItemKey`, `amount` and, on a decision, `comment`. A draft reply reads the latest decision from these entries (`server/providers/support-agents/draft-settled.ts`).

A ticket with any document on it, drafts included, cannot be deleted (`TICKET_HAS_APPROVALS`): the document is the record of a decision.

## Turned on by the application

An imported version waits for an administrator to use it and open submissions. At the user's request the application does that once (`openSupportApprovalOnce` in `server/support/approval-flow.ts`, run by `server/providers/approvals.ts` after the plugin's startup import): while the approval's settings row has revision 0, meaning nobody has ever opened or closed it, it uses the current version, which opens submissions. Once anyone has, it never acts again, so an administrator who closes submissions keeps them closed.

Every later change to the package is imported at startup as a new version, which the plugin leaves waiting for an administrator. At the user's request (2026-12-22) the application uses it at once (`activateNewestSupportApprovalImport`, run by the same `ready` before the one-time opening): the newest imported version waiting to be used, when newer than the one in use, becomes current through the plugin's management service with `enableFlow` false, so submissions stay open or closed as they were. Documents already running keep their own version. A version that cannot be used (an invalid package, missing people) is logged and the older one stays. A version made in the designer is never used by it.

## Pages

The plugin's approval center is left out (`@nocobase/app-plugin-approvals:approvals` in `excludedRouteIds`, `client/runtime.ts`), and the application's own pages stand at its address, `client/pages/support/approvals/`: the list by view (`/approvals/approver`, `mine`, `all`), an approval's page, the new and edit forms, and the ticket's Approvals card. The plugin's notices link to `/approvals/<number>`, which `list.tsx` sends on to the viewer's default view; keep that redirect.

- **Reading** goes through `server/routes/support/approvals.ts` (`GET /approvals`, `/approvals/:approvalId`, `/tickets/:ticketId/approvals`, `/approvalTicketOptions`), which adds the ticket's facts to the plugin's documents (`server/support/approvals.ts`). Whether the reader may open one, and what they may do with it, is the plugin's answer (`approvalViewsToken`), never worked out here. Anyone may see what waits on them and what they applied for; every approval (`all`, the All tab) needs `approvalFlows.documents` `view`, which supervisors hold since 2026-12-23 (`202612230001_support_supervisor_view_approvals`) and agents, at the user's request, do not: grant it to others in the role editor. A ticket's card shows an approval's line to whoever may view the ticket, its description and comments only to who may open it, and a draft only to its applicant.
- **Writing** goes to the plugin's own routes through `useApprovalApi()`; the application has no write route. The submission's operation key is the plugin's `requestId`, so sending again after an unknown result repeats nothing.
- A draft and a returned approval are the applicant's to edit. Withdrawing one that waits hands it back to its applicant too (since the plugin's 3.0.0-beta.3): the plugin keeps it as `returned` with `revisionCause` `withdraw` on its run, which the API answers as `withdrawnToRevise` and the pages word as Withdrawn (`approvalStatusKey`). Cancel ends one the applicant holds, for good: the plugin's status `withdrawn`, worded Canceled. As with a return, a withdrawal alone writes nothing on the ticket's timeline; the cancellation does (`approvalWithdrawn`).
- The plugin leaves `statusChangedAt` empty on a draft and does not move `updatedAt` on a step, so ordering by last update merges the two (`lastMoved`).

## Notifications

The plugin notifies approvers and applicants itself; the application sends no approval notices of its own. The sidebar counts what is pending on the viewer (`server/support/navigation-counts.ts`), and open pages follow the `support:approvals` topic (`.agents/rules/live-updates.md`). Administrators manage the approval under System settings › Approvals. Approvers are every member of the supervisor role, so a real supervisor also sees the demo dataset's pending approvals (`.agents/rules/demo-data.md`).
