# Workflow management

Read this when changing System settings › Automation › Workflow management, or adding a workflow to it.

## One page, no tabs

Workflow management is one page (`client/pages/support/workflows/`, decided 2026-11-30 at the user's request):

- `/settings/workflows` lists every workflow (`definitions.tsx`), each with how many records it has run on and when last.
- `/settings/workflows/:lifecycle` is a workflow's own page (`definition.tsx`): its diagram, whose lines open their parameters in a dialog named by the address's hash, and under it the records it runs on (`executions.tsx`, `#executions`), filtered and paged in the address's search.
- `/settings/workflows/:lifecycle/:recordId` is one record's run (`execution.tsx`), shown in place of the workflow's page.

It had Definitions and Executions tabs (`/settings/workflows/definitions`, `/settings/workflows/executions`) until then. Those addresses redirect (`legacy.tsx`): `definitions` to the list, `definitions/:lifecycle` to the workflow's page, `executions` to the executions of the workflow its `workflow` parameter named (tickets by default), `executions/:lifecycle/:recordId` and the older `executions/:ticketId` to the run.

This is a deliberate departure from the AGENTS.md rule to keep the Definitions and Executions tabs: every workflow still has its definition, its diagram, its parameters and its execution history, on its own page rather than across two tabs. A new workflow joins the list and gets the same page. `WorkflowManagementLayout` of `client/extensions/nocobase-workflow-management/` is no longer used by the page; its list and detail parts are.
