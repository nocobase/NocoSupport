import { expect, test, vi } from 'vitest';
import {
  clientScriptOf,
  deploy,
  runStudioCli,
  validateHealth,
  validateRelease,
} from '../../scripts/ci/deploy-studio.mjs';

const env = {
  STUDIO_CLI: 'unused',
  NB_STUDIO_SERVER: 'https://studio.example.test',
  NB_STUDIO_API_KEY: 'unused',
  STUDIO_APP_URL: 'https://app.example.test/support/',
  STUDIO_TARGET: 'linux-x64',
  STUDIO_NODE_MAJOR: '24',
  RELEASE_REF: 'refs/tags/v1.2.3',
};
const metadata = {
  repository: 'example/support',
  sha: 'abc',
  sha256: 'digest',
  version: '1.2.3',
  clientScript: 'assets/index-release.js',
};

function fixture() {
  const release = {
    id: 'r',
    appId: 'support',
    sourceCommit: metadata.sha,
    checksum: metadata.sha256,
  };
  const outcome = { appId: 'support', releaseId: 'r' };
  const upload = {
    superseded: false,
    release,
    deployed: { ...outcome, deployment: { id: 'd' } },
  };
  const deployed = { ...outcome, status: 'succeeded', release };
  let time = 0;
  const options = {
    env,
    metadata,
    cli: vi.fn<(args: string[]) => Promise<unknown>>(),
    health: vi.fn(async (_url: string) =>
      validateHealth({ ok: true, app: { name: 'support' } }),
    ),
    page: vi.fn(async (_url: string) => metadata.clientScript),
    summary: vi.fn(),
    now: () => time,
    wait: async (ms: number) => {
      time += ms;
    },
    timeout: 30000,
  };
  return { options, upload, deployed, release, outcome };
}

test('only a matching release tag and the expected app and entry script qualify', () => {
  validateRelease(env, metadata.version);
  expect(() => validateRelease(env, '1.2.4')).toThrow('release tag');
  expect(() => validateHealth({ ok: true, app: { name: 'other' } })).toThrow(
    'another app',
  );
  expect(() => validateHealth({ ok: false, app: { name: 'support' } })).toThrow(
    'ok=true',
  );
  expect(
    clientScriptOf('<script src="/assets/index-release.js"></script>'),
  ).toBe(metadata.clientScript);
  expect(() => clientScriptOf('<html/>')).toThrow('no entry script');
});

test('polls without uploading again and waits for the new page after health recovers', async () => {
  const { options, upload, deployed, release, outcome } = fixture();
  options.cli
    .mockResolvedValueOnce(upload)
    .mockResolvedValueOnce({ ...outcome, status: 'queued' })
    .mockResolvedValueOnce(deployed)
    .mockResolvedValueOnce(release)
    .mockResolvedValueOnce({ app: { currentDeploymentId: 'd' } });
  options.health.mockRejectedValueOnce(new Error('starting'));
  options.page.mockResolvedValueOnce('old build');
  await expect(deploy(options)).resolves.toBe('succeeded');
  expect(options.cli.mock.calls.map(([args]) => args)).toEqual([
    [
      'deploy',
      '--app',
      'support',
      '--repository',
      metadata.repository,
      '--sha',
      metadata.sha,
      '--file',
      'storage/exports/dist.tar.gz',
      '--json',
    ],
    ['deploy', 'get', 'support', 'd', '--json'],
    ['deploy', 'get', 'support', 'd', '--json'],
    ['release', 'get', 'support', 'r', '--json'],
    ['app', 'get', 'support', '--json'],
  ]);
  expect(options.health).toHaveBeenCalledWith(
    env.STUDIO_APP_URL + 'api/healthz',
  );
  expect(options.health).toHaveBeenCalledTimes(3);
  expect(options.page).toHaveBeenCalledWith(env.STUDIO_APP_URL);
  expect(options.page).toHaveBeenCalledTimes(2);
});

test('pending approval stops before polling or probing the application', async () => {
  const { options, upload, outcome } = fixture();
  options.cli.mockResolvedValueOnce({
    ...upload,
    deployed: {
      ...outcome,
      request: { status: 'pending', id: 'request', url: '/approve' },
    },
  });
  await expect(deploy(options)).resolves.toBe('pending');
  expect(options.summary).toHaveBeenCalledWith(
    expect.stringContaining('https://studio.example.test/approve'),
  );
  expect(options.cli).toHaveBeenCalledTimes(1);
  expect(options.health).not.toHaveBeenCalled();
  expect(options.page).not.toHaveBeenCalled();
});

test.each([
  ['failed', 'digest', 'Deployment stopped (failed)'],
  ['succeeded', 'other', 'Deployed bytes differ'],
  ['deploying', 'digest', 'Deployment timed out'],
])(
  'rejects %s with checksum %s before checking health',
  async (status, checksum, message) => {
    const { options, upload, deployed } = fixture();
    options.cli
      .mockResolvedValueOnce(upload)
      .mockResolvedValue({ ...deployed, status, release: { checksum } });
    await expect(deploy(options)).rejects.toThrow(message);
    expect(options.health).not.toHaveBeenCalled();
    expect(options.summary).not.toHaveBeenCalledWith(
      expect.stringContaining('Deployed:'),
    );
  },
);

test('an uncertain upload is never retried or quoted', async () => {
  const { options } = fixture();
  const execute = vi.fn(() => {
    throw Object.assign(new Error('private output'), {
      code: 'ETIMEDOUT',
      stdout: 'private output',
    });
  });
  options.cli.mockImplementation(async (args) =>
    runStudioCli(env, args, execute),
  );
  await expect(deploy(options)).rejects.toThrow(
    /^Studio archive upload failed: process timeout after 600s\. Whether Studio received the upload is unknown\.(?!.*private output)/u,
  );
  expect(execute).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(options.summary.mock.calls)).not.toContain(
    'private output',
  );
});
