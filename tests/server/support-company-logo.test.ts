import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

import { createStandaloneServer } from '../../server/standalone.js';
import { companiesResource } from '../../server/support/resources.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type Session = Awaited<ReturnType<typeof signIn>>;
type TestApp = Parameters<typeof signIn>[0];
type Body = Record<string, any>;

const operationKey = () => `${Date.now()}.${randomUUID()}`;

const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44,
  0x52,
]);

async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
  key: string = operationKey(),
) {
  const response = await session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': key,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : undefined) as Body,
  };
}

async function upload(
  session: Session,
  name: string,
  content: Uint8Array = PNG,
  type = 'image/png',
) {
  const form = new FormData();
  form.append('file', new File([content], name, { type }));
  const response = await session.fetch('/supportFiles/uploadOne', {
    method: 'POST',
    headers: { origin: 'http://localhost' },
    body: form,
  });
  const body = (await response.json()) as Body;
  expect(response.status).toBe(201);
  return body.data.record as Body;
}

async function download(testApp: TestApp, url: string, session?: Session) {
  const full = `http://localhost${url}`;
  const response = session
    ? await session.fetch(full)
    : await testApp.fetch(new Request(full));
  return {
    status: response.status,
    type: response.headers.get('content-type'),
  };
}

async function person(
  testApp: TestApp,
  admin: Session,
  username: string,
  sets: string[],
) {
  const password = 'Support-test-123!';
  const created = await send(admin, 'POST', '/users', {
    name: username,
    username,
    email: `${username}@example.test`,
    password,
    roleScopes: { app: sets },
  });
  expect(created.status).toBe(201);
  return signIn(testApp, { username, password });
}

test('a company logo: set, read, replaced and removed with the company’s permissions', async ({
  app,
  request,
  testApp,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  // No session: 401, before anything else.
  expect((await request('/companies/x/logo', { method: 'PUT' })).status).toBe(
    401,
  );
  expect(
    (await request('/companies/x/logo', { method: 'DELETE' })).status,
  ).toBe(401);

  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const viewerSet = await send(admin, 'POST', '/authorization/permissionSets', {
    key: 'company-logo-viewer',
    title: 'Company viewer',
    grants: [
      companiesResource
        .reference()
        .grant({ view: { companies: 'allRecords' } }),
    ],
  });
  expect(viewerSet.status).toBe(201);
  const lead = await person(testApp, admin, 'logolead', ['support-supervisor']);
  const viewer = await person(testApp, admin, 'logoviewer', [
    'company-logo-viewer',
  ]);
  const nobody = await person(testApp, admin, 'logonobody', []);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: 'Logo Robotics',
      ownerId: lead.user.id,
    })
  ).body.data;
  expect(company.logo).toBeNull();
  const path = `/companies/${company.id}/logo`;

  // Not an image: refused, and the company keeps no logo.
  const pdf = await upload(
    lead,
    'brochure.pdf',
    new TextEncoder().encode('%PDF-1.7'),
    'application/pdf',
  );
  const refused = await send(lead, 'PUT', path, { fileId: pdf.id });
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('LOGO_NOT_IMAGE');

  // Without the company's edit: 403, whatever the file.
  const viewerUpload = await upload(viewer, 'viewer.png');
  expect(
    (await send(viewer, 'PUT', path, { fileId: viewerUpload.id })).status,
  ).toBe(403);
  expect((await send(viewer, 'DELETE', path)).status).toBe(403);
  expect((await send(nobody, 'DELETE', path)).status).toBe(403);

  // Set: answered, and in the detail and the list.
  const first = await upload(lead, 'logo.png');
  const set = await send(lead, 'PUT', path, { fileId: first.id });
  expect(set.status).toBe(200);
  expect(set.body.data).toMatchObject({
    fileId: first.id,
    mimeType: 'image/png',
  });
  const logoUrl = set.body.data.contentUrl as string;
  expect(logoUrl).toMatch(new RegExp(`/uploads/support/${first.id}\\.png$`));
  const detail = (await send(viewer, 'GET', `/companies/${company.id}`)).body
    .data;
  expect(detail.logo).toMatchObject({ fileId: first.id, contentUrl: logoUrl });
  const listed = (await send(viewer, 'GET', '/companies?q=Logo')).body
    .data as Body[];
  expect(listed.find((c) => c.id === company.id)?.logo).toMatchObject({
    fileId: first.id,
  });
  // An edit of the company answers its logo too.
  const patched = await send(lead, 'PATCH', `/companies/${company.id}`, {
    version: detail.version,
    city: 'Hangzhou',
  });
  expect(patched.body.data.logo).toMatchObject({ fileId: first.id });
  // A contact of the company carries its logo, in the contact list and on the contact.
  const contact = await send(lead, 'POST', '/contacts', {
    name: 'Logo Contact',
    companyId: company.id,
  });
  expect(contact.status).toBe(201);
  const contacts = (
    await send(lead, 'GET', `/contacts?companyId=${company.id}`)
  ).body.data as Body[];
  expect(contacts[0]?.company).toMatchObject({
    id: company.id,
    logo: { fileId: first.id, contentUrl: logoUrl },
  });
  const shownContact = (
    await send(lead, 'GET', `/contacts/${contact.body.data.id}`)
  ).body.data;
  expect(shownContact.company.logo).toMatchObject({ fileId: first.id });

  // Read with the company's view; nobody else gets the bytes.
  const read = await download(testApp, logoUrl, viewer);
  expect(read.status).toBe(200);
  expect(read.type).toBe('image/png');
  expect((await download(testApp, logoUrl, nobody)).status).toBe(404);
  expect((await download(testApp, logoUrl)).status).toBe(401);

  // Never among the company's attachments, nor deletable as one.
  const files = (await send(lead, 'GET', `/companies/${company.id}/files`)).body
    .data;
  expect(files.files).toEqual([]);
  expect(
    (
      await send(
        lead,
        'DELETE',
        `/companies/${company.id}/files/${String(first.id)}`,
      )
    ).status,
  ).toBe(404);

  // Replacing it deletes the previous file.
  const second = await upload(lead, 'logo-2.webp', webp());
  const replaced = await send(lead, 'PUT', path, { fileId: second.id });
  expect(replaced.status).toBe(200);
  expect(replaced.body.data.fileId).toBe(second.id);
  expect((await download(testApp, logoUrl, lead)).status).toBe(404);
  // A file already used is not attachable again.
  expect(
    (await send(lead, 'PUT', path, { fileId: second.id })).body.error.reason,
  ).toBe('FILE_NOT_ATTACHABLE');

  // Administration lists the logo under its company.
  const admins = await send(lead, 'GET', '/attachments?owner=company');
  expect(admins.status).toBe(200);
  expect(
    (admins.body.data as Body[]).find((row) => row.id === second.id)?.owner,
  ).toMatchObject({ type: 'company', id: company.id, label: 'Logo Robotics' });

  // Removed: the file is gone and the company has none; removing again answers the same.
  const secondUrl = replaced.body.data.contentUrl as string;
  expect((await send(lead, 'DELETE', path)).status).toBe(204);
  expect((await download(testApp, secondUrl, lead)).status).toBe(404);
  expect(
    (await send(lead, 'GET', `/companies/${company.id}`)).body.data.logo,
  ).toBeNull();
  expect((await send(lead, 'DELETE', path)).status).toBe(204);
});

test('a logo is at most 2 MB', async ({ testApp }) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, 'logobig', ['support-supervisor']);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: 'Big Logo Co',
      ownerId: lead.user.id,
    })
  ).body.data;
  const big = new Uint8Array(2 * 1024 * 1024 + 1);
  big.set(PNG);
  const file = await upload(lead, 'big.png', big);
  const refused = await send(lead, 'PUT', `/companies/${company.id}/logo`, {
    fileId: file.id,
  });
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('LOGO_TOO_LARGE');
});

/** The first bytes of a WebP file (RIFF....WEBP). */
function webp(): Uint8Array {
  return new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50,
    0x38, 0x20,
  ]);
}
