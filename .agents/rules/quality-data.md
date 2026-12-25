# Quality and performance test data

`APP_TEST_DATA=quality` makes an isolated test instance build the quality dataset at startup and write
`storage/quality/manifest.json` (mode 0600), which a NocoBase Studio quality test reads before testing permissions,
performance and the interface. An ordinary start leaves the variable unset and nothing happens.

## Where it lives

- `server/config/app.ts` declares `app.testData` (`APP_TEST_DATA`, `quality` or `perf`) and `app.testDataPassword`
  (`QUALITY_SEED_PASSWORD`, secret, 12–128 characters).
- `server/test-data/provider.ts` is registered last in `server/providers/index.ts`. Before writing anything it fails
  startup unless the public origin is `http://127.0.0.1:<port>`, sample data and Demo Mode are off and the local disk
  driver is `fs`.
- `server/test-data/quality/identities.ts` holds the identity ladder and who may read, edit or delete what.
- `server/test-data/quality/workflow-records.ts` makes the approvals, form requests, mailboxes, failed agent runs and
  skills; `server/test-data/approval.ts` starts an approval through the approvals plugin for both datasets.
- `server/test-data/quality/seed.ts` refuses a database with the demo dataset or with business rows it did not write,
  creates everything, keeps the ids in the `supportSettings` row `quality-dataset-v1`, and rebuilds the manifest from
  that row on a repeat start without writing.
- `tests/server/quality-test-data.test.ts` signs every identity in and checks each list against the API.

## Performance baseline

Use a disposable installation with its own empty business database, local storage and initial administrator.
For example, start a configured installation with
`APP_TEST_DATA=perf APP_SAMPLE_DATA=false APP_PUBLIC_ORIGIN=http://127.0.0.1:13998 APP_SERVER_PORT=13998 pnpm dev`.
Leave Demo Mode off. The performance dataset uses the installation administrator, whom it also gives the
`support-agent` role by name: an approval's flow lets only a holder of a support role start one, and root does not
count. No other staff or service fixture can sign in, and none can send mail, post to chat, synchronize a source or run
a model. All key records are disabled.

One portal contact, the contact of the first portal ticket, has an account and can sign in to the portal. Set
`QUALITY_SEED_PASSWORD` for its password; it is set once, on the first start that names one. Left unset, the account
has no credential until an administrator resets the contact's portal password. The manifest's `portalContact` identity
gives its email, ids and the variable's name, never the password.

`server/test-data/perf/records.ts` uses seed 1367 and stable, per-table sequences. Keep each namespace and the
existing order of random choices when extending the baseline. The administrator, the installed triage skill and
the six platform connection slots already have ids when the provider runs, and the installation numbers the approval
draft and the default access rule. Match them by role, slug, platform, ticket reference (`refKey`) and rule key when
comparing separate installations. All other generated ids are identical across fresh databases.

- 25 users including the administrator and the portal contact, 4 services, 250 companies, 250 service terms, 1,000 contacts and 20 tags.
- 5,000 tickets, 25,000 timeline entries, 5,000 ticket tags and 5,000 participants.
- 1,250 tasks with 1,250 ticket links and 2,500 entries.
- One approval draft of the administrator on the first ticket, and one default access rule that lists no action, so it
  grants nothing.
- 500 completed agent runs, one evaluation, one knowledge gap, one source and one help article with a space and version.
- Seven connections, six bound chats with six contact links, one assignment rule and one notification rule.
- One form request, one API client, three disabled keys including one system key, one mail server, account,
  identity, mailbox and pending message.

`perf/lifecycles.ts` runs the registered initial transitions in memory on the empty installation's default parameters.
The generator persists the records, execution history, snapshots and usage facts in batches in one transaction.
`perf/seed.ts` checks the destination tables before inserting anything and records the import in
`supportSettings` under `performance-dataset-v1`. Restarting verifies the ids and relationships before regenerating
the files. The approvals plugin runs its own transactions, so the draft is made after that one, and a start cut short
in between makes it on the next. Use a fresh database if you have changed the baseline.

`storage/performance/manifest.json` groups ids and relationships by collection under `entities`, with totals in
`counts`. Use `storage/performance/params.json` as the collector's `paramsFile` and copy its `routeBindings` into
the collector configuration. It binds, by route id, what a shared name cannot: the platform-specific groups, the legacy
evaluation redirects, the approval designer (flow, installed version and the `fields` tab, which is its form), the
approval's management page, the default access editor, whose `:key` is a rule where the role editor's is a role, and
the portal's pages, which open the portal contact's ticket and are measured signed in as that contact. `missing` lists
the two parameters without a record: an invitation token is a one-time credential, and an assistant execution is read
from the conversation the Agents plugin saves in a format of its own, which no public service imports. The completed
agent runs are fixed rows and stand in for no model call. The legacy capability page (`:entryId`) only redirects to
Plugins, so any value opens it.

Run `tests/server/performance-test-data.test.ts` for startup, database and API checks and
`tests/client/performance-params.test.ts` for coverage of the application and plugin routes.

## The quality identities

Staff: administrator (root), two supervisors, two agents and a person with only Member. Customers: two portal
contacts in a company that does not share tickets, and two in one that does. Each identity is the nearest outsider of
the next one: the second supervisor for the approval step assigned to the first, the second agent for the first one's
task and approvals, the colleague for a customer's ticket.

User management never assigns the unrestricted root set, so the seed gives root through the permission sets directly.
A customer's account is made by `syncPortalAccount`, as turning portal access on makes it, and holds no role.

Grants in the manifest are read from the running permission sets: `<resource>/<action>`, with `.related` where a
record scope limits the action, and `<type>:<id>/<action>` for pages and settings. A scan reads a wildcard as no
grant, so root's list names every registered business and catalog action it is permitted, the page grants the
other identities hold, since the server has no list of the client's pages, and every action the API document names
(`x-cli.action`) that it holds, the ones only the agents plugin's caller gate answers included (`agents.*`, `user/read`).

Besides the people and their records, the seed makes one record for each page that opens a record by id (PM-2995), so
the interface test needs nothing made by hand: a company's service term, an assignment rule (off, so it assigns no
ticket another test creates), a customer's API access with its service account and key, a help center article, an
external document source (off, so it never fetches its address), a system key without permissions and a personal key
of the administrator that may view one low-risk thing. The manifest lists them under `entities` (`companyServices`,
`assignmentRules`, `supportApiClients`, `knowledgeDocs`, `knowledgeSources`, `systemApiKeys` keyed by the service
account the page opens, `apiKeys`) with the ids their routes need. They are settings records: a settings permission
reaches them, not a reader list, so they have no protected entry.

A manual ticket of their own (`workflow`) carries the records of work that waits, failed or changed, so no earlier
ticket gains an entry:

| `entities`                         | What it holds                                                                 | Read by                                                                      | Written by                                               |
| ---------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------- |
| `approvals`                        | A reusable draft, a pending request, and one for each operation that ends one | The applicant (`agent`), supervisors, administrator                          | The applicant; the step in `taskId` only by `supervisor` |
| `formRequests`                     | A pending request, one to ignore and an ignored one to restore                | All support staff                                                            | All support staff                                        |
| `supportMailboxes`, `mailSyncRuns` | Two mailboxes with a failed and a completed run each                          | Supervisors, administrator                                                   | Supervisors, administrator                               |
| `agentRuns`                        | A failed triage and a failed investigation                                    | All support staff on the ticket; the list only supervisors and administrator | Nobody                                                   |
| `skills`                           | Two skills with two versions each                                             | Administrator                                                                | Administrator                                            |

The mailboxes can never send or receive: each is off, its mail account is `disabled`, holds no credential and names no
server, and its identity may not send. Turning one on is refused (`MAIL_ACCOUNT_INVALID`), as is retrying or cancelling
a run in its log. Never leave a synchronization run `pending` or `running`, or an agent run `queued` or
`running`: a job would take it up. The skills are attached to no agent.

Every record has a marker ending in `.`, so no marker is part of another one, and the scan's search for markers in
responses finds only the record it means. An agent run answers no text of its own, so its id is its marker.

## Keeping it true

- Changing a permission set's seed, a record scope or what a route checks changes who may do what. Update the lists
  in `identities.ts` and run the test, which fails on any disagreement with the API.
- A new business table the generator writes goes into `BUSINESS_TABLES` in `seed.ts`, so the isolation check covers it.
- A new page that opens a record by id needs that record in `pageRecords` and in `entities`; the test reads each one
  back through the route its page reads.
- A route the API document gives no business action for needs an entry in `DECLARATIONS`, and a route that needs an
  external platform the isolated instance lacks needs one in `CONDITIONS`.
- Every protected record has one base entry without `on`: who reads it anywhere (customers through the portal, a
  company's contacts on its shared tickets) and who changes it. An entry with `on` only replaces those lists for the
  operations it names, such as the portal's routes, deleting, or refreshing a followed issue, which reading allows.
- Each condition lists the `errors` its absence answers with; a scan refuses a condition without them and excuses only
  those answers. A new route that reaches an external platform adds its platform's errors.
- Operations that delete, lock an account out or decide are bound in `bindings.paths` to records kept for them: the
  spare company, contact, task, mailbox and skill, the manual ticket, a portal contact and a staff account no identity
  signs in as, an approval for each operation that ends one, and the form requests to ignore and restore. Companies and contacts in use cannot be deleted (`COMPANY_IN_USE`,
  `CONTACT_IN_USE`), and only tickets entered by hand can be.
- Every operation key the manifest names (`on`, `bindings.paths`) must match an operation of the API document, or the
  scan reports it unused; the test checks this against the generated document.
- The marker row records its shape's version; a database seeded by an earlier version is refused, not upgraded.

## Known gaps

The manifest covers companies, contacts, tickets, tasks, portal tickets, approvals, form requests, support mailboxes,
failed agent runs and skills. Other settings pages, knowledge, pending mail, the API channel, files and the remaining
ticket sub-resources have no protected records or declarations yet; a quality test reports them as without data.

Making a ticket of a form request always answers `WEB_FORM_MAILBOX_REQUIRED` here, which `CONDITIONS` excuses: it needs
a mailbox that works.
