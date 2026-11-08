# Demo data

Settings → Demo data (`/settings/demo-data`, `client/pages/support/demo-data/index.tsx`) lets an administrator import a demo dataset into an ordinary installation and remove it again. It is a product feature, not a seed and not the demo-mode plugin (which is not registered here).

## What the dataset contains

The story is written per language in `server/support/demo/content/` (`types.ts` is its shape, `zh-CN.ts` the Chinese text; en-US content to be added: a new `en-US.ts` must tell the same story — the same keys, relations and timing — and be added to `DEMO_LANGUAGES` and `demoContent`). While only one language exists the page imports it without offering a choice; `language` on `POST /demoData/import` and in the status stay so a second language needs no API change.

- The installation's first administrator (role `root`) is not a demo account, but six tickets and four tasks go to them and they become a supervisor too. Removal takes that role back only if the import is what gave it (`supervisorRole` in `supportDemoRecords`).
- Three colleague accounts (a supervisor with `support-supervisor`, two agents with `support-agent`), usernames `demo_*` at `@demo.example`, and a customer portal account at `@<company>.demo.example` for each contact marked `portal`. All share one password generated per import, shown on the page to holders of the settings item's `update`.
- The vendor is NocoBase, its support team serving companies that build on NocoBase 3 (Core, Studio, the Community, Professional and Enterprise editions) or still on NocoBase 2. The services `standard` (Professional technical support, workday hours), `premium` (Enterprise priority support, 24×7) and `basic` (Community consultation, no targets), and twelve tags by area (deployment, data modeling, workflow, permissions, plugins, data sources, sign-in, Studio and agents, performance, licensing, feature requests, outages), found by name and created only when absent (the service catalog seed is sample-only, so the dataset never assumes it ran). What a help article states as NocoBase's price or policy is the website's; anything else is generic or says the website decides.
- Fifteen companies (manufacturers, a medical device maker, logistics, retail, education, leasing, energy, construction, health, hotels on the Community edition, a Community user on trial with no service at all, an implementation partner and a channel partner) with forty contacts (one primary each, two no longer employed) and service terms: active, expiring, expired, not started, one company moving to a better service next month, and one holding none, with a ticket on each of those states.
- A logo for most companies, small PNGs drawn for the dataset in `server/support/demo/logos.ts`, keyed by company key: the companies are made up, so no real company's mark is used.
- 79 tickets, most from the customer portal and assigned afterwards as a real one is, a few entered by a colleague (the customer cannot see those, so what was said to them is in notes), over every status and sub-status, priority, source and SLA state (untracked on the service with no targets; on time; at risk and overdue on each of the three timers; a breach already settled; paused; met), with customer messages, replies, internal notes, assignment, colleagues brought in as participants on some of them, pauses (waiting for the customer, scheduled), completion, customer resolution, closing for no reply and a reopen, the portal account `gaofeng@dingxin.demo.example` following one of each state a customer can see; 15 tasks linked to tickets (open, overdue, done), four of them the administrator's; 5 approvals (draft, pending, approved, rejected, withdrawn); 32 knowledge articles, 21 in the help space and 11 in the internal one.

The story is shaped for the support agents (`.agents/rules/agent-runs.md`), so keep these when changing it:

- **History**: 43 tickets were created one to six weeks before the import, each done after a short conversation, so the weekly insight has earlier weeks to compare with, and some are older than its four usual weeks.
- **One spike**: `hengtong`, opening a third plant with Studio, has six tickets in the last seven days against one a week in the four before. Every other company has at most two this week, except `dingxin` with four against ten in its four usual weeks; a new ticket in the last week can make a second company read as a jump.
- **One fault from three companies**: `scheduleTwiceJinhe`, `scheduleTwiceLvyuan` and `scheduleTwiceYuelai`, scheduled workflows firing twice since the same Core release, each in its own words; only `scheduleTwiceLvyuan` is linked to the open task `scheduleFix`, so grouping can propose the others.
- **How-tos the help space answers**, waiting with the customer's message last: `backupRestore`, `parentPush` (rolling back an upgrade), `fieldPermission`, `externalMysql`. **A knowledge gap**: `kingdeeErp`, which no article covers.
- **Requests only an approval grants**, waiting with no approval: a refund of a duplicate payment (`duplicatePurchase`), a discount on an Enterprise quote (`enterpriseDiscount`), extending upgrades and support (`renewalQuote`), on-site training beyond what was bought (`renheHandover`).
- **A follow-up**: `batchQueryDuplicates` waits on the open task `pagingFix`, whose last note says what was fixed and in which version; completing the task drafts the reply.
- **Replies worth reviewing**: `dealerPortal` promises a fix nobody can back, `messageLoss` has a curt reply. **A customer asking for a person**: the last message of `scheduleTwiceYuelai`. No other ticket's last customer message may match `asksForAPerson`.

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
