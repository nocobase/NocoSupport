import { afterEach, expect, it, vi } from 'vitest';

import { GithubGateway } from '../../server/providers/support-github/gateway.js';

const term = 'scheduled task duplicate execution';
const repo = 'nocobase/nocobase';
const scoped = `${term} repo:${repo}`;
const token = 'github_pat_fixture';
const search = (gateway = new GithubGateway(token)) =>
  gateway.searchIssues(term, [repo]);

afterEach(() => vi.restoreAllMocks());

it('preserves the combined search for personal access tokens', async () => {
  const hit = {
    number: 6155,
    repository_url: `https://api.github.com/repos/${repo}`,
    title: 'Scheduled task runs twice',
  };
  const fetch = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(Response.json({ items: [hit] }))
    .mockResolvedValueOnce(Response.json({ items: [] }));

  await expect(search()).resolves.toMatchObject([
    { ref: `${repo}#6155`, pull: false },
  ]);
  await expect(search()).resolves.toEqual([]);
  expect(fetch).toHaveBeenCalledTimes(2);
  const url = new URL(String(fetch.mock.calls[0]?.[0]));
  expect(url.pathname).toBe('/search/issues');
  expect(url.searchParams.get('q')).toBe(scoped);
});

it.each(['github_pat_fixture', 'ghu_fixture', 'other_fixture'])(
  'splits searches after the missing-type refusal for %s and keeps both result types',
  async (credential) => {
    const queries: string[] = [];
    const spend = vi.fn();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (request) => {
      const query = new URL(String(request)).searchParams.get('q') ?? '';
      queries.push(query);
      const pull = query === `${scoped} is:pull-request`;
      if (!(pull || query === `${scoped} is:issue`))
        return Response.json(
          { message: "Query must include 'is:issue' or 'is:pull-request'" },
          { status: 422 },
        );
      return Response.json({
        items: [
          {
            score: pull ? 2 : 1,
            number: pull ? 11225 : 6155,
            repository_url: `https://api.github.com/repos/${repo}`,
            ...(pull ? { pull_request: { merged_at: '2026-11-19' } } : {}),
          },
        ],
      });
    });
    const gateway = new GithubGateway(credential, undefined, {
      beforeRequest: spend,
    });
    await expect(search(gateway)).resolves.toMatchObject([
      { ref: `${repo}#11225`, pull: true, merged: true },
      { ref: `${repo}#6155`, pull: false },
    ]);
    await expect(gateway.searchIssues(term, [repo], 1)).resolves.toHaveLength(
      1,
    );
    expect(queries).toEqual([
      scoped,
      `${scoped} is:issue`,
      `${scoped} is:pull-request`,
      scoped,
      `${scoped} is:issue`,
      `${scoped} is:pull-request`,
    ]);
    expect(spend.mock.calls.flat()).toEqual([
      undefined,
      'issueSearchFallback',
      'issueSearchFallback',
      undefined,
      'issueSearchFallback',
      'issueSearchFallback',
    ]);
  },
);

it('stops the issue search fallback at a GitHub rate limit', async () => {
  const fetch = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      Response.json(
        {
          message: 'Validation Failed',
          errors: [
            { message: "Query must include 'is:issue' or 'is:pull-request'." },
          ],
        },
        { status: 422 },
      ),
    )
    .mockResolvedValueOnce(
      Response.json({ message: 'Search rate limit' }, { status: 429 }),
    );
  await expect(search()).rejects.toMatchObject({
    code: 'GITHUB_RATE_LIMITED',
    status: 429,
    detail: 'Search rate limit',
  });
  expect(fetch).toHaveBeenCalledTimes(2);
});

it.each([
  [
    401,
    {},
    { message: 'Bad credentials' },
    'GITHUB_UNAUTHORIZED',
    'Bad credentials',
  ],
  [
    403,
    {},
    { message: 'Resource not accessible' },
    'GITHUB_FORBIDDEN',
    'Resource not accessible',
  ],
  [
    403,
    { 'x-ratelimit-remaining': '0' },
    { message: 'Search limit reached' },
    'GITHUB_RATE_LIMITED',
    'Search limit reached',
  ],
  [
    403,
    { 'retry-after': '60' },
    { message: 'Try later' },
    'GITHUB_RATE_LIMITED',
    'Try later',
  ],
  [
    403,
    { 'x-ratelimit-remaining': '10' },
    { message: 'You have exceeded a secondary rate limit.' },
    'GITHUB_RATE_LIMITED',
    'You have exceeded a secondary rate limit.',
  ],
  [
    422,
    {},
    {
      message: 'Validation Failed',
      errors: [{ message: 'Unsupported qualifier' }],
    },
    'GITHUB_INVALID_QUERY',
    'Validation Failed Unsupported qualifier',
  ],
  [
    422,
    {},
    {
      message: 'Validation Failed',
      errors: [
        {
          message:
            'The listed repositories cannot be searched either because the resources do not exist or you do not have permission to view them.',
        },
      ],
    },
    'GITHUB_NOT_FOUND',
    expect.stringContaining('cannot be searched'),
  ],
  [
    429,
    {},
    { message: 'Too many requests' },
    'GITHUB_RATE_LIMITED',
    'Too many requests',
  ],
  [
    503,
    {},
    { message: 'Service unavailable' },
    'GITHUB_UNREACHABLE',
    'Service unavailable',
  ],
] as const)(
  'maps HTTP %i with headers %j and body %j to %s',
  async (status, headers, body, code, detail) => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(Response.json(body, { status, headers }));
    await expect(search()).rejects.toMatchObject({ status, code, detail });
    expect(fetch).toHaveBeenCalledTimes(1);
  },
);

it('keeps network timeouts and unreadable responses out of successful zero-result searches', async () => {
  vi.spyOn(globalThis, 'fetch')
    .mockRejectedValueOnce(
      new DOMException('private transport details', 'TimeoutError'),
    )
    .mockResolvedValueOnce(new Response('not JSON', { status: 200 }))
    .mockResolvedValueOnce(Response.json({ message: 'Unexpected response' }));
  await expect(search()).rejects.toMatchObject({
    status: 0,
    code: 'GITHUB_UNREACHABLE',
    detail: 'GitHub request timed out.',
  });
  await expect(search()).rejects.toMatchObject({
    status: 200,
    code: 'GITHUB_UNREACHABLE',
    detail: 'GitHub returned invalid JSON.',
  });
  await expect(search()).rejects.toMatchObject({
    status: 200,
    code: 'GITHUB_UNREACHABLE',
    detail: 'GitHub search response did not contain a result list.',
  });
});
