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
record scope limits the action, `<type>:<id>/<action>` for pages and settings, and `*` for root.

## Keeping it true

- Changing a permission set's seed, a record scope or what a route checks changes who may do what. Update the lists
  in `identities.ts` and run the test, which fails on any disagreement with the API.
- A new business table the generator writes goes into `BUSINESS_TABLES` in `seed.ts`, so the isolation check covers it.
- A route the API document gives no business action for needs an entry in `DECLARATIONS`, and a route that needs an
  external platform the isolated instance lacks needs one in `CONDITIONS`.
- Companies and contacts in use cannot be deleted by anyone (`COMPANY_IN_USE`, `CONTACT_IN_USE`), and only tickets
  entered by hand without approvals can be. The spare company, the spare contact and the manual ticket carry those
  delete boundaries.

## Known gaps

The manifest covers companies, contacts, tickets, tasks, approvals and portal tickets. Settings pages, knowledge,
agent runs, mail, the API channel, files and the remaining ticket sub-resources have no protected records or
declarations yet; a quality test reports them as without data.
