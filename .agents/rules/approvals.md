# Business approvals

Read this before changing how a ticket's request is approved: the approval package, its hooks, the functions they call, or what a ticket shows of its approvals.

Since 2026-12-22 business approvals are the approvals plugin's (`@nocobase/app-plugin-approvals`). The application's own approvals (its tables `approvals`, `approvalItems`, `approvalComments`, `approvalActivities`, its lifecycle definition and its pages) were removed at the user's request, their tables and records dropped without conversion. `@nocobase/lifecycle` stays: tickets and tasks still use it, and so does the plugin.

## The package

One approval, `support-request`, lives in `approvals/support-request/` as repository-managed files: `approval.json`, `model.json`, `flow.json`, `permissions.json`, `locales/` (all twelve languages), `hooks/`, `lib/` and `tests/`. Change it there, never in the designer: Definition editing online needs the Professional edition, and startup imports a changed package as a new version, which the application then uses (see below).

- Fields: the item asked for (refund, discount, longer service, support beyond what was bought, other), an amount, a description and attachments; the ticket's number and title are read-only, filled at start.
- Who starts: support agents and supervisors (roles `support-agent`, `support-supervisor`). Who decides: one step, any one supervisor (`support-supervisor`), who may approve, reject (with a comment) or return it to the applicant. The applicant may withdraw it until someone acts. With nobody to decide, starting fails (`onEmpty: fail`). This is what the plugin's Community edition supports: no applicant-picked approver, transfer or extra signers, which the old approvals had per item.
- Check and test it with `pnpm nocobase approvals check approvals/support-request --offline --json` and `pnpm nocobase approvals test approvals/support-request --json`; every rule of the flow has a case in `tests/`.

## Linked to a ticket

Every document belongs to one ticket through its `refKey`, `ticket:<number>` (`server/support/approval-ref.ts`). The number, not the id: the plugin shows a reference, and finds documents by it, only when it reads as `<prefix>:<digits>`, and drops one any text field repeats; so the document keeps the ticket's number as an integer field. The ticket page creates the draft with that `refKey` through the plugin's API and opens it in the approval center; the plugin's start page has no way to set one, so a document started there is refused when submitted (`error.noTicket`).

Who may name a ticket is checked before the plugin's transaction, in the ejected create route (`server/overrides/@nocobase/app-plugin-approvals/routes/center/create-document.ts`, `assertApprovalTicket`): the creator must be able to view the ticket (`TICKET_NOT_FOUND`), which must not be merged (`TICKET_MERGED`). Not in a hook: hooks run inside the approval's transaction, and on SQLite reading the grants there waits for the one connection the transaction holds until the hook's time runs out. The create route is the only one that sets a `refKey`.

The hooks call two functions registered by `server/providers/approvals.ts` through `approvalFunctionsToken`, which read and write only on the approval's transaction:

- `support.approvalTicket` (`beforeStart`): the ticket's number and title, kept on the document; the start is refused when there is no ticket (`error.noTicket`, `error.ticketGone`) or it was merged since the draft was saved (`error.ticketMerged`).
- `support.recordApproval` (`afterStart`, `node.supervisor.afterAct`, `afterEnd` for a withdrawal or termination): writes the timeline entry on the ticket through `appendEntry`, so whoever acted becomes a participant and the ticket moves up its lists. The actions keep their old names (`approvalSubmitted`, `approvalApproved`, `approvalRejected`, `approvalWithdrawn`), and the changes carry `approvalId` and `approvalNumber` (both the document's id), `approvalItemKey`, `amount` and, on a decision, `comment`. A draft reply reads the latest decision from these entries (`server/providers/support-agents/draft-settled.ts`).

A ticket with any document on it, drafts included, cannot be deleted (`TICKET_HAS_APPROVALS`): the document is the record of a decision.

## Turned on by the application

An imported version waits for an administrator to use it and open submissions. At the user's request the application does that once (`openSupportApprovalOnce` in `server/support/approval-flow.ts`, run by `server/providers/approvals.ts` after the plugin's startup import): while the approval's settings row has revision 0, meaning nobody has ever opened or closed it, it uses the current version, which opens submissions. Once anyone has, it never acts again, so an administrator who closes submissions keeps them closed.

Every later change to the package is imported at startup as a new version, which the plugin leaves waiting for an administrator. At the user's request (2026-12-22) the application uses it at once (`activateNewestSupportApprovalImport`, run by the same `ready` before the one-time opening): the newest imported version waiting to be used, when newer than the one in use, becomes current through the plugin's management service with `enableFlow` false, so submissions stay open or closed as they were. Documents already running keep their own version. A version that cannot be used (an invalid package, missing people) is logged and the older one stays. A version made in the designer is never used by it.

## Notifications and pages

The plugin notifies approvers and applicants itself and holds pending approvals in its approval center (`/approvals`, with its own menu entry and count); the application sends no approval notices of its own and has no approvals page. Administrators manage the approval under System settings › Approvals. Approvers are every member of the supervisor role, so a real supervisor also sees the demo dataset's pending approvals (`.agents/rules/demo-data.md`).
