import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { apiDocsToken } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect, it } from 'vitest';

import {
  seedQualityData,
  type QualityManifest,
} from '../../server/test-data/quality/seed.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

const origin = 'http://127.0.0.1:13999';
const password = 'quality-test-password';
const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: {
      publicOrigin: origin,
      testData: 'quality',
      testDataPassword: password,
    },
    auth: {
      secret: 'test-auth-secret-at-least-32-characters',
      trustedOrigins: [origin, 'http://localhost'],
    },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type Session = Awaited<ReturnType<typeof signIn>>;
type ProtectedEntry = QualityManifest['protected'][number];

const STAFF = [
  'administrator',
  'supervisor',
  'otherSupervisor',
  'agent',
  'otherAgent',
  'member',
];
const CUSTOMERS = [
  'customer',
  'customerColleague',
  'sharedCustomer',
  'sharedColleague',
];

async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
) {
  const response = await session.fetch(path.replace(/^\/api/, ''), {
    method,
    headers: {
      'content-type': 'application/json',
      origin,
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : undefined) as {
      data?: Record<string, unknown>;
    },
  };
}

const readManifest = async (app: { paths: { storage(p: string): string } }) =>
  JSON.parse(
    await readFile(app.paths.storage('quality/manifest.json'), 'utf8'),
  ) as QualityManifest;

/** The edit each record's PATCH route takes, keeping its marker. */
const EDITS: Record<string, (marker: string) => Record<string, unknown>> = {
  companies: (marker) => ({ description: `${marker} edited` }),
  contacts: () => ({ jobTitle: 'Edited' }),
  tickets: (marker) => ({ title: `${marker} edited` }),
  tasks: (marker) => ({ title: `${marker} edited` }),
  approvals: (marker) => ({ description: `${marker} edited` }),
};

test('builds the quality dataset at startup, matching what the API enforces', async ({
  app,
  testApp,
}) => {
  const manifest = await readManifest(app);
  const identity = (key: string) => {
    const found = manifest.identities.find((i) => i.key === key);
    if (!found) throw new Error(`No ${key} identity.`);
    return found;
  };
  expect(manifest.identities.map((i) => i.key)).toEqual([
    ...STAFF,
    ...CUSTOMERS,
  ]);
  // The grants come from the running permission sets; the unrestricted administrator's name every action, so it holds
  // whatever anyone else does (a business action without the `.related` reach a record scope gives it; a catalog
  // item's action names, such as a page's or a setting's, as they are).
  const adminGrants = identity('administrator').grants;
  expect(adminGrants).not.toContain('*');
  for (const { key, grants } of manifest.identities)
    for (const grant of grants)
      // An action may itself be named by reach, such as an agent workspace's `edit.related`.
      expect(adminGrants, `${key}'s ${grant}`).toContain(
        grant.includes(':') || adminGrants.includes(grant)
          ? grant
          : grant.replace(/\.related$/, ''),
      );
  expect(identity('agent').grants).toEqual(
    expect.arrayContaining([
      'support.tickets/view',
      'support.tickets/handle',
      'support.companies/edit',
      'support.tasks/handle.related',
      'support.approvals/delete.related',
      'support.approvals/decide.related',
    ]),
  );
  for (const grant of [
    'support.tickets/delete',
    'support.tickets/assign',
    'support.companies/delete',
    'support.tasks/delete',
  ])
    expect(identity('agent').grants).not.toContain(grant);
  expect(identity('supervisor').grants).toEqual(
    expect.arrayContaining([
      'support.tickets/delete',
      'support.tasks/handle',
      'support.approvals/delete',
      'support.approvals/decide.related',
    ]),
  );
  expect(identity('member').grants).toEqual([]);
  for (const key of CUSTOMERS) expect(identity(key).grants).toEqual([]);
  expect(manifest.entities.companies).toHaveLength(3);
  expect(manifest.entities.contacts).toHaveLength(6);
  expect(manifest.entities.tickets).toHaveLength(6);
  expect(manifest.entities.tasks).toHaveLength(4);
  expect(manifest.entities.approvals).toHaveLength(3);
  for (const table of [
    'companyServices',
    'assignmentRules',
    'supportApiClients',
    'knowledgeDocs',
    'knowledgeSources',
    'systemApiKeys',
    'apiKeys',
  ])
    expect(manifest.entities[table]).toHaveLength(1);
  expect(manifest.disposableIdentities).toHaveLength(8);
  expect(JSON.stringify(manifest)).not.toContain(password);
  // What a scan needs to start: every protected record has one base entry, every condition names its errors.
  const bases = manifest.protected.filter((entry) => !entry.on);
  // Records a settings permission reaches, not a reader list: the service, the spare account and what the pages that
  // open a record by id need.
  const settingsRecords = [
    'services',
    'users',
    'companyServices',
    'assignmentRules',
    'supportApiClients',
    'knowledgeDocs',
    'knowledgeSources',
    'systemApiKeys',
    'apiKeys',
  ];
  const recordIds = Object.entries(manifest.entities)
    .filter(([table]) => !settingsRecords.includes(table))
    .flatMap(([, rows]) => rows.map((row) => row.id));
  expect(bases.map((entry) => entry.id).sort()).toEqual(recordIds.sort());
  for (const condition of manifest.conditions)
    expect(condition.errors).not.toHaveLength(0);
  // Every operation key the manifest names matches an operation of the API document, as the scan matches them:
  // `METHOD /path` or `/path`, either ending in `*` for a prefix.
  const document = await app.container.resolve(apiDocsToken).getDocument();
  const operations = Object.entries(document.paths ?? {}).flatMap(
    ([path, item]) =>
      Object.keys(item ?? {})
        .filter((method) =>
          ['get', 'post', 'put', 'patch', 'delete'].includes(method),
        )
        .map((method) => ({ method: method.toUpperCase(), path })),
  );
  const documented = (key: string) => {
    const [method, rest] = /^[A-Z]+ /.test(key)
      ? [key.slice(0, key.indexOf(' ')), key.slice(key.indexOf(' ') + 1)]
      : [null, key];
    return operations.some(
      (op) =>
        (!method || method === op.method) &&
        (rest.endsWith('*')
          ? op.path.startsWith(rest.slice(0, -1))
          : rest === op.path),
    );
  };
  const keys = [
    ...manifest.protected.flatMap((entry) => entry.on ?? []),
    ...manifest.declarations.flatMap((entry) => entry.on),
    ...manifest.conditions.flatMap((entry) => entry.on),
    ...Object.keys(manifest.bindings.paths),
  ];
  expect(keys.filter((key) => !documented(key))).toEqual([]);
  // The administrator also holds the actions the document names that only the agents plugin's caller gate answers.
  expect(adminGrants).toEqual(
    expect.arrayContaining(['users/view', 'agents.agents/view']),
  );

  const sessions = new Map<string, Session>();
  for (const { key, signIn: credentials } of manifest.identities)
    sessions.set(
      key,
      await signIn(testApp, { email: credentials.email, password }),
    );
  const everyone = [...sessions.keys()];
  const admin = sessions.get('administrator')!;
  const entries = (predicate: (entry: ProtectedEntry) => boolean) =>
    manifest.protected.filter(predicate);
  const versionOf = async (path: string) =>
    Number((await send(admin, 'GET', path)).body.data?.version);

  // Each page that opens a record by id finds the one the dataset made, through the route that page reads.
  const one = (table: string) => manifest.entities[table][0];
  const listed = async (path: string, id: string | null) => {
    const { status, body } = await send(admin, 'GET', path);
    expect([path, status]).toEqual([path, 200]);
    return (body.data as unknown as { id: string }[]).some(
      (row) => row.id === id,
    );
  };
  const service = one('companyServices');
  expect(
    await listed(`/companies/${service.companyId}/services`, service.id),
  ).toBe(true);
  expect(await listed('/assignmentRules', one('assignmentRules').id)).toBe(
    true,
  );
  expect(await listed('/supportApiClients', one('supportApiClients').id)).toBe(
    true,
  );
  expect(await listed('/knowledgeSources', one('knowledgeSources').id)).toBe(
    true,
  );
  for (const path of [
    `/companyServices/${service.id}`,
    `/knowledge/docs/${one('knowledgeDocs').id}`,
    `/systemApiKeys/${one('systemApiKeys').id}`,
    // Named in full: `send` takes a leading `/api` off the path.
    `/api/apiKeys/${one('apiKeys').id}`,
  ])
    expect([path, (await send(admin, 'GET', path)).status]).toEqual([
      path,
      200,
    ]);

  const paths = manifest.bindings.paths;
  const pendingId =
    paths['POST /api/lifecycles/approvals/{recordId}/fire']!.recordId!;

  // The portal shows a customer their own contact and company, and their colleagues on the tickets a sharing company's
  // customers see.
  for (const key of CUSTOMERS) {
    const pages = [];
    for (const page of [
      '/portal/me',
      '/portal/overview',
      '/portal/tickets?scope=company',
    ])
      pages.push((await send(sessions.get(key)!, 'GET', page)).body);
    const me = JSON.stringify(pages);
    for (const entry of bases.filter((e) =>
      ['companies', 'contacts'].includes(e.entity),
    ))
      expect(
        me.includes(entry.markers[0]!),
        `${key} seeing ${entry.markers[0]}`,
      ).toBe(entry.read.includes(key));
  }

  // Reading and editing every record through the business pages, by every identity. The submitted approval cannot be
  // edited by anyone: it is decided below.
  for (const entry of bases.filter((e) => e.id !== pendingId)) {
    const path = entry.readBack!;
    for (const key of everyone) {
      const session = sessions.get(key)!;
      const read = await send(session, 'GET', path);
      expect(read.status === 200, `${key} reading ${path}`).toBe(
        entry.read.includes(key) && STAFF.includes(key),
      );
      if (read.status === 200)
        expect(JSON.stringify(read.body)).toContain(entry.markers[0]);
      const write = await send(session, 'PATCH', path, {
        ...EDITS[entry.entity]!(entry.markers[0]!),
        version: await versionOf(path),
      });
      expect(write.status === 200, `${key} editing ${path}`).toBe(
        entry.write.includes(key) && STAFF.includes(key),
      );
    }
  }

  // Resetting a portal password reaches the portal contact no identity signs in as.
  const sparePortal = manifest.entities.contacts!.find(
    (row) => row.key === 'sparePortal',
  )!;
  expect(paths['POST /api/contacts/{contactId}/portalPassword']).toEqual({
    contactId: sparePortal.id,
  });
  expect(
    (await send(admin, 'POST', `/contacts/${sparePortal.id}/portalPassword`))
      .status,
  ).toBe(200);

  // The portal: each customer ticket reaches its contact, and their colleagues where the company shares tickets.
  for (const entry of entries((e) => !!e.readBack?.startsWith('/api/portal/')))
    for (const key of everyone) {
      const session = sessions.get(key)!;
      const read = await send(session, 'GET', entry.readBack!);
      expect(read.status === 200, `${key} reading ${entry.readBack}`).toBe(
        entry.write.includes(key),
      );
      const write = await send(session, 'POST', `${entry.readBack}/messages`, {
        content: `${entry.markers[0]} from ${key}`,
      });
      expect(
        write.status === 201 || write.status === 200,
        `${key} writing to ${entry.readBack}`,
      ).toBe(entry.write.includes(key));
    }

  // Deciding the submitted approval: everyone else is refused, then its approver approves it.
  const pending = bases.find((e) => e.id === pendingId)!;
  const decide = (key: string) =>
    send(
      sessions.get(key)!,
      'POST',
      `/lifecycles/approvals/${pending.id}/fire`,
      {
        transition: 'approve',
        input: {},
        requestId: randomUUID(),
      },
    );
  for (const key of everyone.filter((k) => !pending.write.includes(k)))
    expect(
      (await decide(key)).status,
      `${key} deciding`,
    ).toBeGreaterThanOrEqual(400);
  expect((await decide(pending.write[0]!)).status).toBe(200);

  // Deleting reaches only the records kept for it: everyone outside the list is refused, then the last one in it
  // deletes.
  const deletes = entries(
    (e) => !!e.on?.some((op) => op.startsWith('DELETE ')),
  );
  expect(deletes).toHaveLength(5);
  for (const entry of deletes) {
    expect(Object.values(paths[entry.on![0]!]!)).toEqual([entry.id]);
    const path = `/api/${entry.entity}/${entry.id}`;
    for (const key of everyone.filter((k) => !entry.write.includes(k)))
      expect(
        (await send(sessions.get(key)!, 'DELETE', path)).status,
        `${key} deleting ${path}`,
      ).toBeGreaterThanOrEqual(400);
    const last = entry.write.at(-1)!;
    expect(
      (await send(sessions.get(last)!, 'DELETE', path)).status,
      `${last} deleting ${path}`,
    ).toBeLessThan(300);
  }

  // A second start on the same database writes nothing new.
  const again = await seedQualityData(app, password);
  expect(again.reused).toBe(true);
  expect(again.manifest.entities).toEqual(manifest.entities);
}, 300_000);

test('refuses a database holding business data it did not write', async ({
  app,
  testApp,
}) => {
  const manifest = await readManifest(app);
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const created = await send(admin, 'POST', '/companies', {
    name: 'A real company',
    ownerId: manifest.identities.find((i) => i.key === 'supervisor')?.id,
  });
  expect(created.status).toBe(201);
  await expect(seedQualityData(app, password)).rejects.toThrow(
    /isolated database without other business data \(companies\)/,
  );
}, 120_000);

it('refuses to start the dataset outside an isolated instance', async () => {
  const { default: TestDataProvider } =
    await import('../../server/test-data/provider.js');
  const start = (settings: Record<string, unknown>) => {
    const values: Record<string, unknown> = {
      'app.testData': 'quality',
      'app.publicOrigin': origin,
      'drive.disks.local.driver': 'fs',
      'app.testDataPassword': password,
      ...settings,
    };
    const app = {
      config: { get: (key: string) => values[key] },
      container: {
        has: () => settings.demo === true,
        resolve: () => ({ enabled: true }),
      },
    };
    return new TestDataProvider(app as never).ready();
  };
  await expect(start({ 'app.testData': undefined })).resolves.toBeUndefined();
  for (const kind of ['quality', 'perf']) {
    const attempt = (settings: Record<string, unknown>) =>
      start({ 'app.testData': kind, ...settings });
    await expect(
      attempt({ 'app.publicOrigin': 'https://support.example.com' }),
    ).rejects.toThrow(/127\.0\.0\.1/);
    await expect(
      attempt({ 'app.publicOrigin': 'http://127.0.0.1' }),
    ).rejects.toThrow(/explicit port/);
    await expect(attempt({ 'app.sampleData': true })).rejects.toThrow(
      /sampleData=false/,
    );
    await expect(attempt({ demo: true })).rejects.toThrow(/Demo Mode/);
    await expect(attempt({ 'drive.disks.local.driver': 's3' })).rejects.toThrow(
      /driver=fs/,
    );
  }
  await expect(start({ 'app.testDataPassword': 'short' })).rejects.toThrow(
    /QUALITY_SEED_PASSWORD/,
  );
});
