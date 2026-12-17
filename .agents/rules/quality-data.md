# Quality test data

`APP_TEST_DATA=quality` makes an isolated test instance build the quality dataset at startup and write
`storage/quality/manifest.json` (mode 0600), which a NocoBase Studio quality test reads before testing permissions,
performance and the interface. An ordinary start leaves the variable unset and nothing happens.

## Where it lives

- `server/config/app.ts` declares `app.testData` (`APP_TEST_DATA`, `quality` or `perf`) and `app.testDataPassword`
  (`QUALITY_SEED_PASSWORD`, secret, 12–128 characters).
- `server/test-data/provider.ts` is registered last in `server/providers/index.ts`. Before writing anything it fails
  startup unless the public origin is `http://127.0.0.1:<port>`, sample data and Demo Mode are off and the local disk
  driver is `fs`. `perf` fails: Support has no performance dataset yet.
- `server/test-data/quality/identities.ts` holds the identity ladder and who may read, edit or delete what.
- `server/test-data/quality/seed.ts` refuses a database with the demo dataset or with business rows it did not write,
  creates everything, keeps the ids in the `supportSettings` row `quality-dataset-v1`, and rebuilds the manifest from
  that row on a repeat start without writing.
- `tests/server/quality-test-data.test.ts` signs every identity in and checks each list against the API.

## The identities

Staff: administrator (root), two supervisors, two agents and a person with only Member. Customers: two portal
contacts in a company that does not share tickets, and two in one that does. Each identity is the nearest outsider of
the next one: the second supervisor for the approval assigned to the first, the second agent for the first one's task
and draft, the colleague for a customer's ticket.

User management never assigns the unrestricted root set, so the seed gives root through the permission sets directly.
A customer's account is made by `syncPortalAccount`, as turning portal access on makes it, and holds no role.

Grants in the manifest are read from the running permission sets: `<resource>/<action>`, with `.related` where a
record scope limits the action, and `<type>:<id>/<action>` for pages and settings. A scan reads a wildcard as no
grant, so root's list names every registered composite and catalog action it is permitted, the page grants the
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

Every record has a marker ending in `.`, so no marker is part of another one, and the scan's search for markers in
responses finds only the record it means.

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
  spare company, contact, task and draft, the manual ticket, a portal contact and a staff account no identity signs in
  as, and the submitted approval. Companies and contacts in use cannot be deleted (`COMPANY_IN_USE`,
  `CONTACT_IN_USE`), and only tickets entered by hand without approvals can be.
- Every operation key the manifest names (`on`, `bindings.paths`) must match an operation of the API document, or the
  scan reports it unused; the test checks this against the generated document.
- The marker row records its shape's version; a database seeded by an earlier version is refused, not upgraded.

## Known gaps

The manifest covers companies, contacts, tickets, tasks, approvals and portal tickets. Settings pages, knowledge,
agent runs, mail, the API channel, files and the remaining ticket sub-resources have no protected records or
declarations yet; a quality test reports them as without data.
