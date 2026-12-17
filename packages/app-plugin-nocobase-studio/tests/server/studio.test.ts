import {
  type ConnectionsService,
  type OpenConnection,
  outboundPolicy,
} from '@nocobase/app-plugin-connections/server';
import { IssueGoneError } from '@nocobase/app-plugin-issue-tracking/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  parseStudioCredential,
  parseStudioRef,
  studioCredentialText,
  StudioApiError,
} from '../../server/gateway.js';
import {
  DefaultStudioService,
  STUDIO_CAPABILITY_OFF,
  studioSettingsSchema,
} from '../../server/services/studio.js';
import {
  FakeStudio,
  KEY,
  OWNER,
  PROJECTS,
  SERVICE_KEY,
} from '../helpers/fake-studio.js';

const studio = new FakeStudio();
// The fake Studio runs on this machine, over plain HTTP.
beforeAll(() => {
  outboundPolicy.allowPrivateTargets = true;
  return studio.start();
});
afterAll(() => studio.stop());

const connection = (
  token: string,
  settings: Record<string, unknown> = {},
): OpenConnection => ({
  id: 'c1',
  platform: 'studio',
  name: 'Studio',
  enabled: true,
  settings: { server: studio.address, ...settings },
  identity: null,
  state: 'ok',
  lastError: null,
  checkedAt: null,
  failures: 0,
  pausedUntil: null,
  capabilities: ['issues'],
  capabilityChecks: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  secrets: { token },
});

function service(open?: OpenConnection) {
  const warnings: string[] = [];
  return {
    warnings,
    studio: new DefaultStudioService({
      connections: () =>
        ({
          open: (id: string) =>
            Promise.resolve(open && open.id === id ? open : undefined),
        }) as unknown as ConnectionsService,
      logger: { warn: (_context, message) => warnings.push(message) },
    }),
  };
}

const PROJECT = PROJECTS[0]!.id;

describe('NocoBase Studio as an issue tracker', () => {
  it('reads links by identifier or id, refusing another server', async () => {
    const { tracker } = service().studio;
    const open = connection(KEY);
    const found = studio.issue('PM-7', { title: 'Crash', statusKey: 'done' });
    const ref = tracker.parseRef(`${studio.address}/issues/PM-7`);
    expect(ref).toEqual({ key: 'PM-7', server: studio.address });
    const issue = await tracker.read(open, ref!);
    expect(issue).toMatchObject({
      key: found.id,
      label: 'PM-7',
      kind: 'issue',
      title: 'Crash',
      closed: true,
    });
    // A stored key is the id, read again as one.
    expect(await tracker.read(open, tracker.refOf(found.id)!)).toMatchObject({
      label: 'PM-7',
    });
    studio.issue('PM-8', { statusKey: 'cancelled' });
    expect((await tracker.read(open, { key: 'PM-8' })).closed).toBe(true);
    await expect(
      tracker.read(
        open,
        parseStudioRef('https://other.test/main/issues/PM-7')!,
      ),
    ).rejects.toBeInstanceOf(IssueGoneError);
    await expect(tracker.read(open, { key: 'PM-999' })).rejects.toSatisfy(
      (error) =>
        error instanceof IssueGoneError && error.code === 'STUDIO_NOT_FOUND',
    );
    await expect(
      tracker.read(connection('wrong'), { key: 'PM-7' }),
    ).rejects.toSatisfy(
      (error) =>
        error instanceof StudioApiError &&
        !(error instanceof IssueGoneError) &&
        error.code === 'STUDIO_UNAUTHORIZED',
    );
    expect(tracker.validContainer(PROJECT)).toBe(true);
    expect(tracker.validContainer('no/slash')).toBe(false);
  });

  it('lists projects by name and people as assignees', async () => {
    const { tracker } = service().studio;
    const open = connection(KEY);
    expect((await tracker.containers(open)).map((one) => one.name)).toEqual([
      'NocoBase 3',
      'NocoCRM',
    ]);
    expect(await tracker.container(open, PROJECT)).toEqual({
      fullName: PROJECT,
      hasIssues: true,
    });
    expect(await tracker.assignees(open, PROJECT)).toEqual([
      { id: 'u-ann', name: 'Ann', detail: 'ann@nocobase.example' },
    ]);
  });

  it('owns a new issue by email, then the default owner, and uploads its files', async () => {
    studio.members.push({ userId: 'u-pm', name: 'PM', email: OWNER });
    const { tracker } = service().studio;
    // The person with the email.
    await tracker.create(connection(SERVICE_KEY), PROJECT, {
      title: 'By email',
      body: 'See ![shot](attachment://f1) and [log](attachment://f2)',
      ownerEmail: OWNER.toUpperCase(),
      files: [
        {
          id: 'f1',
          filename: 'shot.png',
          contentType: 'image/png',
          bytes: new Uint8Array([1, 2]),
        },
      ],
    });
    const byEmail = studio.created.at(-1)!;
    expect(byEmail).toMatchObject({
      ownerUserId: 'u-pm',
      attachmentIds: ['a-1'],
    });
    expect(byEmail.description).toBe(
      `See ![shot](http://127.0.0.1:${studio.port}/main/api/projects/attachments/a-1/content) and log`,
    );
    expect(studio.uploads.at(-1)).toEqual({
      name: 'shot.png',
      type: 'image/png',
    });
    // Nobody with that email: the default owner.
    await tracker.create(
      connection(SERVICE_KEY, { defaultOwner: 'u-ann' }),
      PROJECT,
      { title: 'Default', body: null, ownerEmail: 'nobody@example.com' },
    );
    expect(studio.created.at(-1)).toMatchObject({ ownerUserId: 'u-ann' });
    // Picked on the form: that person.
    await tracker.create(connection(SERVICE_KEY), PROJECT, {
      title: 'Picked',
      body: null,
      assignee: 'u-ann',
    });
    expect(studio.created.at(-1)).toMatchObject({ ownerUserId: 'u-ann' });
    // An organization key with nobody to own it is refused as Studio says.
    await expect(
      tracker.create(connection(SERVICE_KEY), PROJECT, {
        title: 'Nobody',
        body: null,
      }),
    ).rejects.toMatchObject({ code: 'STUDIO_OWNER_REQUIRED' });
    // A person's key owns it itself.
    const own = await tracker.create(connection(KEY), PROJECT, {
      title: 'Mine',
      body: null,
    });
    expect(own.title).toBe('Mine');
  });

  it('tests a connection, inspects a credential and lists people for a connection', async () => {
    const open = connection(KEY);
    const { studio: subject } = service(open);
    await expect(subject.platform().test(open)).resolves.toEqual({
      identity: { login: OWNER },
    });
    await expect(
      subject.inspect({ server: studio.address, token: SERVICE_KEY }),
    ).resolves.toEqual({ login: 'Support bot' });
    expect((await subject.members('c1')).map((one) => one.id)).toContain(
      'u-ann',
    );
    await expect(subject.members('other')).rejects.toMatchObject({
      code: 'STUDIO_NOT_CONNECTED',
    });
    expect(subject.platform().webhook).toBeUndefined();
  });

  it('normalizes the server in its settings and reads old credentials', () => {
    expect(
      studioSettingsSchema.parse({ server: 'studio.example.com/main/' }),
    ).toEqual({ server: 'https://studio.example.com/main' });
    expect(() => studioSettingsSchema.parse({ server: '' })).toThrow();
    expect(() =>
      studioSettingsSchema.parse({ server: 'x.test', other: 1 }),
    ).toThrow();
    const text = studioCredentialText({
      server: 'studio.example.com/main',
      token: 'k',
    });
    expect(parseStudioCredential(text)).toEqual({
      server: 'https://studio.example.com/main',
      token: 'k',
    });
    expect(
      parseStudioCredential('{"server":"https://s.test","key":"old"}'),
    ).toEqual({ server: 'https://s.test', token: 'old' });
    expect(parseStudioCredential('nope')).toBeNull();
  });

  it('does nothing issues are for while they are switched off', async () => {
    const open = { ...connection(KEY), capabilities: [] };
    const { studio: subject } = service(open);
    expect(subject.platform().capabilities).toEqual([{ id: 'issues' }]);
    // No project to open an issue in, and no new issue.
    expect(await subject.tracker.containers(open)).toEqual([]);
    const before = studio.created.length;
    await expect(
      subject.tracker.create(open, PROJECT, { title: 'New', body: '' }),
    ).rejects.toMatchObject({ code: STUDIO_CAPABILITY_OFF });
    expect(studio.created).toHaveLength(before);
    // An issue already linked is still read.
    studio.issue('PM-21', { title: 'Kept' });
    await expect(
      subject.tracker.read(open, { key: 'PM-21' }),
    ).resolves.toMatchObject({ title: 'Kept' });
  });
});
