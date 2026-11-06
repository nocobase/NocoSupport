# Demo data

Settings → Demo data (`/settings/demo-data`, `client/pages/support/demo-data/index.tsx`) lets an administrator import a demo dataset into an ordinary installation and remove it again. It is a product feature, not a seed and not the demo-mode plugin (which is not registered here).

## What the dataset contains

The story is written per language in `server/support/demo/content/` (`types.ts` is its shape, `zh-CN.ts` the Chinese text; en-US content to be added: a new `en-US.ts` must tell the same story — the same keys, relations and timing — and be added to `DEMO_LANGUAGES` and `demoContent`). While only one language exists the page imports it without offering a choice; `language` on `POST /demoData/import` and in the status stay so a second language needs no API change.

- The installation's first administrator (role `root`) is not a demo account, but six tickets go to them and they become a supervisor too. Removal takes that role back only if the import is what gave it (`supervisorRole` in `supportDemoRecords`).
- Three colleague accounts (a supervisor with `support-supervisor`, two agents with `support-agent`), usernames `demo_*` at `@demo.example`, and a customer portal account at `@<company>.demo.example` for each contact marked `portal`. All share one password generated per import, shown on the page to holders of the settings item's `update`.
- The services `标准支持` and `高级支持`, one more with no targets, and six tags, found by name and created only when absent (the service catalog seed is sample-only, so the dataset never assumes it ran).
- Seven companies with seventeen contacts (one primary each, two no longer employed) and service terms: active, expiring, expired, not started, one company moving to a better service next month, and one holding none, with a ticket on each of those states.
- A logo for most companies, small PNGs drawn for the dataset in `server/support/demo/logos.ts`: the companies are made up, so no real company's mark is used.
- 46 tickets, most from the customer portal and assigned afterwards as a real one is, a few entered by a colleague (the customer cannot see those, so what was said to them is in notes), over every status and sub-status, priority, source and SLA state (untracked on a service the dataset adds with no targets; on time; at risk and overdue on each of the three timers; a breach already settled; paused; met), with customer messages, replies, internal notes, assignment, colleagues brought in as participants on some of them, pauses (waiting for the customer, scheduled), completion, customer resolution, closing for no reply and a reopen, the portal account `gaofeng@dingxin.demo.example` following one of each state a customer can see; 9 tasks linked to tickets (open, overdue, done); 5 approvals (draft, pending, approved, rejected, withdrawn).

Times are hours relative to the import, so SLA timers (on time, warning, breached), due dates and service terms look alive whenever it is imported.

## How it is written

`server/support/demo/import.ts` writes through the domain: `createTicket`, `createTask`, `createApproval`/`submitApproval` and the lifecycle transitions, `appendEntry`/`appendTaskEntry`, the SLA functions the entries route uses, `syncPortalAccount`, and user management for the accounts. The lifecycles run on a second runtime with a clock the story sets (`createClockedLifecycleRuntime` in `server/providers/lifecycles.ts`), so every transition and entry is dated when the story says it happened; `createTicket`, `createTask` and `createApproval` take that time as an optional argument. Demo tickets skip the assignment rules (`autoAssign: false`), and every owner, actor and approver is a demo account, so inbox notices reach demo accounts only.

The run state is one row of `supportDemoState` (none, importing, present, removing, failed, with progress, heartbeat and reason); a run is claimed in an idempotent transaction and then runs in the background, one transaction per phase or record; a run whose heartbeat stopped reads as failed. Import is refused unless the state is none: remove first (also after a failed import).

Each customer's portal shows few tickets as unread: `leaveFewUnread` marks the rest of what they can see as read, leaving what waits for them and their two latest replies, so a new reply stands out. The marks go with their tickets on removal.

## How removal stays exact

Every record the import creates is written to `supportDemoRecords` (collection and id) in the transaction that creates it. `server/support/demo/clear.ts` deletes from those ids only: tracked companies with their contacts, terms and tickets (including any added to them by hand), the tickets' entries, tags, participants, links and approvals, the attached files, tracked tasks through `deleteTask`, the lifecycle log and parameter usages of the deleted records, the inbox notices about them or for the demo accounts with their in-app items, and tracked services and tags unless a real record now uses them. Demo accounts are disabled, not deleted (account deletion is not configured, and a deleted account keeps its username); the next import enables them again and resets the password. `supportCustomerAccounts`, which records every account ever issued to a contact so user management lists it with the customers, is left as it is: the demo's customer accounts stay customers' once disabled, and the next import finds their rows already there.

**A new business table the dataset writes to, or one that hangs off a demo record (a foreign key to companies, contacts, tickets, tasks or approvals, or a new file owner type), must be added to `DEMO_COLLECTIONS` in `server/support/demo/records.ts` and to the removal in `clear.ts`**, and `tests/server/support-demo-data.test.ts` extended, or removal will fail on the foreign key or leave rows behind.

## Permission

The settings item `support.demoData` (`read` to see the page and status, `update` to import and remove), seeded to the `support-supervisor` set by `202611020006_support_demo_permissions`.

## Banner

`client/pages/support/demo-data/banner.tsx` shows a notice above every staff page, like NocoCRM's, to whoever holds `support.demoData` / `update` while no dataset is imported (status `none`); it links to Settings → Demo data and shows on that page too. Dismissing it stores `nocosupport:demo-banner-dismissed` in localStorage (this browser only). While an import runs it shows the progress instead, dismissed or not. `DemoDataBannerProvider` (in `client/routing/app-router.tsx`, above `AppLayout`) gives it to the layout through `AppLayoutBannerContext` (`client/layouts/app-layout-banner.ts`), so the layout needs no business services. The customer portal never shows it.
