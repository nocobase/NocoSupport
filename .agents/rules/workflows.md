# Ticket rules (Workflow management)

Read this when changing System settings › Business › Ticket rules, adding a lifecycle, or meeting the template's Workflow management in an upgrade.

## One page for the settings, none for the runs

`/settings/ticket-rules` (route `ticketRules`, `client/pages/support/workflows/`) shows the ticket lifecycle's two parameter groups, waiting for the customer and reopening, as sections of one card, edited in place with one Save (`parameter-card.tsx`; at the user's request there is no dialog and no card per group). The server saves a group at a time under one shared revision (`use-parameter-group.ts`), so Save checks every changed group, then saves them one after another, each at the revision the one before made; another group's save is no conflict. The address's hash (`#waiting-customer`, `#reopening`) puts the focus on a group's days. There is no diagram: the user had the ticket flow diagram removed the same day, since only two of its lines could be set and it pushed the settings down the page. The groups share one saved revision, so a card takes the revision another card's save made rather than calling it a conflict.

It was Workflow management until 2026-12-23, a list of the ticket and task workflows with each one's diagram and executions. The user found it did not belong in System settings: the task workflow has nothing to set, a record's status changes are on its own timeline, and the name promised a workflow builder. Its addresses, `/settings/workflows` and up to three segments below it, redirect here (`legacy.tsx`, routes `workflowsLegacy*`) with their hash.

**This is a deliberate departure from AGENTS.md**, which asks for a Workflow management module with every workflow's definition and executions. Do not bring the module back in an upgrade, and do not add a page for a new lifecycle unless it has parameters or the user asks. What stays:

- The lifecycles, their transition history and their parameters run as before (`.agents/rules/lifecycles.md`).
- `server/routes/support/workflows.ts` still answers every workflow's definition and executions (`/workflows`, `/workflows/:name/executions`), for whoever holds the settings item, with no page over the executions.
- The settings item is still `support.workflows`, so stored grants hold. It also governs the portal's switch and the priority by impact.
- No page uses `client/extensions/nocobase-workflow-management/` or `#components/lifecycle-diagram` now. Both are the template's source and stay for upgrades.
