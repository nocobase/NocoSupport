import {
  GITHUB_NOT_FOUND,
  GithubApiError,
  GithubGateway,
  type GithubCodeHit,
  type GithubComparison,
  type GithubFile,
  type GithubGatewayOptions,
  type GithubIssue,
  type GithubIssueHit,
  type GithubRef,
  type GithubRelease,
  type GithubRepository,
  type GithubThread,
} from '@nocobase/app-plugin-github/server';
import type {
  IssueAssignee,
  NewIssue,
} from '@nocobase/app-plugin-issue-tracking/server';

import {
  DEMO_ASSIGNEES,
  demoAssigneeName,
} from '../support-external/demo-assignees.js';

/**
 * The demo dataset's connection: its token is this placeholder, sealed as any other, and a gateway opened with it is
 * `DemoGithubGateway`, which never reaches GitHub. No token GitHub issues looks like it.
 */
export const DEMO_GITHUB_TOKEN = 'nocobase-demo-token';
/** The account the demo connection says it is. */
export const DEMO_GITHUB_LOGIN = 'perchwood-demo';
/** The made-up repository the demo's tasks follow and its new issues go to. */
export const DEMO_GITHUB_REPO = 'perchwood-demo/perchwood-erp';

const WEB_URL = 'https://github.com';

const isDemoRepo = (repo: string): boolean =>
  repo.toLowerCase() === DEMO_GITHUB_REPO;

const notFound = (): GithubApiError =>
  new GithubApiError(GITHUB_NOT_FOUND, 404);

/**
 * GitHub as the demo connection plays it, as the demo mailbox records its mail as sent: the one made-up repository,
 * which takes new issues numbered after the last one the demo knows and answers any of its numbers as an open issue.
 * Every other repository is one the token cannot see.
 */
export class DemoGithubGateway extends GithubGateway {
  constructor(
    private readonly nextNumber: () => Promise<number>,
    options: GithubGatewayOptions = {},
  ) {
    super(DEMO_GITHUB_TOKEN, undefined, options);
  }

  override viewer(): Promise<{ login: string }> {
    return Promise.resolve({ login: DEMO_GITHUB_LOGIN });
  }

  override repository(repo: string): Promise<GithubRepository> {
    if (!isDemoRepo(repo)) return Promise.reject(notFound());
    return Promise.resolve({ fullName: DEMO_GITHUB_REPO, hasIssues: true });
  }

  override readsContents(repo: string): Promise<boolean> {
    return Promise.resolve(isDemoRepo(repo));
  }

  // What the agents read: fixed answers from the made-up repository only. A search answers what its words match, as
  // GitHub's does, so a ticket about something else finds nothing rather than every issue the demo has (2026-12-08:
  // answered whatever was asked, investigations listed the scheduler issue on a print template ticket to call it
  // unrelated). Releases and comparisons are not searches and stay whole.

  /** The fixed answer, counted as a request; anything outside the made-up repository is not found. */
  private demo<T>(repos: readonly string[], value: T): Promise<T> {
    this.spend();
    if (!repos.length || !repos.every(isDemoRepo))
      return Promise.reject(notFound());
    return Promise.resolve(value);
  }

  override searchIssues(
    q: string,
    repos: readonly string[],
  ): Promise<readonly GithubIssueHit[]> {
    return this.demo(
      repos,
      DEMO_ISSUE_HITS.filter((hit) => matches(q, ISSUE_WORDS[hit.number])),
    );
  }

  override issueThread({ repo, number }: GithubRef): Promise<GithubThread> {
    const thread = DEMO_THREADS.find(
      (one) => one.ref === `${DEMO_GITHUB_REPO}#${number}`,
    );
    if (!thread) {
      this.spend();
      return Promise.reject(notFound());
    }
    return this.demo([repo], thread);
  }

  override releases(repo: string): Promise<readonly GithubRelease[]> {
    return this.demo([repo], DEMO_RELEASES);
  }

  override hasTag(repo: string, tag: string): Promise<boolean> {
    return this.demo(
      [repo],
      DEMO_RELEASES.some((release) => release.tag === tag),
    );
  }

  override compare(
    repo: string,
    base: string,
    head: string,
  ): Promise<GithubComparison> {
    const from = DEMO_RELEASES.findIndex((release) => release.tag === base);
    const to = DEMO_RELEASES.findIndex((release) => release.tag === head);
    const commits = DEMO_COMMITS.filter(
      (commit) => commit.release >= to && commit.release < from,
    ).map(({ release: _release, ...commit }) => commit);
    return this.demo([repo], {
      base,
      head,
      total: commits.length,
      url: `${WEB_URL}/${DEMO_GITHUB_REPO}/compare/${base}...${head}`,
      commits,
    });
  }

  override searchCode(
    q: string,
    repos: readonly string[],
  ): Promise<readonly GithubCodeHit[]> {
    return this.demo(repos, matches(q, CODE_WORDS) ? [DEMO_CODE_HIT] : []);
  }

  override file(
    repo: string,
    path: string,
    ref: string | null,
  ): Promise<GithubFile> {
    if (path.replace(/^\/+/u, '') !== DEMO_CODE_HIT.path) {
      this.spend();
      return Promise.reject(notFound());
    }
    return this.demo([repo], {
      path: DEMO_CODE_HIT.path,
      ref,
      url: `${WEB_URL}/${DEMO_GITHUB_REPO}/blob/${ref ?? 'main'}/${DEMO_CODE_HIT.path}`,
      entries: null,
      content: DEMO_FILE,
      truncated: false,
    });
  }

  override repositories(): Promise<
    readonly { readonly fullName: string; readonly private: boolean }[]
  > {
    return Promise.resolve([{ fullName: DEMO_GITHUB_REPO, private: false }]);
  }

  override issue({ repo, number }: GithubRef): Promise<GithubIssue> {
    if (!isDemoRepo(repo)) return Promise.reject(notFound());
    return Promise.resolve(
      demoIssue(number, { title: `Issue #${number}`, body: null }),
    );
  }

  override async createIssue(
    repo: string,
    input: NewIssue,
  ): Promise<GithubIssue> {
    if (!isDemoRepo(repo)) throw notFound();
    return {
      ...demoIssue(await this.nextNumber(), input),
      assignee: demoAssigneeName(input.assignee ?? undefined),
    };
  }

  override assignees(repo: string): Promise<readonly IssueAssignee[]> {
    if (!isDemoRepo(repo)) return Promise.reject(notFound());
    return Promise.resolve(DEMO_ASSIGNEES);
  }
}

/** An open issue in the made-up repository. */
export function demoIssue(
  number: number,
  input: { readonly title: string; readonly body: string | null },
  options: { readonly pull?: boolean; readonly updatedAt?: Date } = {},
): GithubIssue {
  const label = `${DEMO_GITHUB_REPO}#${number}`;
  return {
    key: label.toLowerCase(),
    label,
    kind: options.pull === true ? 'pull' : 'issue',
    title: input.title,
    body: input.body,
    closed: false,
    url: `${WEB_URL}/${DEMO_GITHUB_REPO}/${options.pull ? 'pull' : 'issues'}/${number}`,
    updatedAt: options.updatedAt ?? new Date(),
  };
}

// The made-up repository's history, as the agents find it: a scheduler bug fixed by a pull request and released in
// v3.2.4, a location issue still open, three releases and the file the fix changed.

const demoUrl = (path: string): string =>
  `${WEB_URL}/${DEMO_GITHUB_REPO}/${path}`;

const DEMO_ISSUE_HITS: readonly GithubIssueHit[] = [
  {
    ref: `${DEMO_GITHUB_REPO}#4821`,
    number: 4821,
    title: 'Scheduled jobs fire twice after upgrading to 3.2.3',
    state: 'closed',
    pull: false,
    merged: false,
    url: demoUrl('issues/4821'),
    updatedAt: '2026-11-12T09:30:00Z',
    excerpt:
      'Since 3.2.3 every cron trigger runs twice at its scheduled time, also on a single instance.',
  },
  {
    ref: `${DEMO_GITHUB_REPO}#4808`,
    number: 4808,
    title: 'Location is hundreds of meters off on some Android devices',
    state: 'open',
    pull: false,
    merged: false,
    url: demoUrl('issues/4808'),
    updatedAt: '2026-11-10T03:00:00Z',
    excerpt:
      'Some Android devices return the cell tower location instead of GPS.',
  },
];

const SCHEDULER_WORDS = [
  'schedule',
  'scheduled',
  'scheduler',
  'scheduling',
  'cron',
  'job',
  'jobs',
  'task',
  'tasks',
  'workflow',
  'workflows',
  'twice',
  'two',
  'double',
  'duplicate',
  'duplicated',
  'duplicates',
  'repeat',
  'repeated',
  'fire',
  'fires',
  'fired',
  'run',
  'runs',
  'running',
  'execute',
  'executed',
  'execution',
  'executions',
  'trigger',
  'triggers',
  'triggered',
  'registertriggers',
  'after',
  'upgrade',
  'upgrading',
  'upgraded',
];

/** The words that find each issue, lowercase: those of its title and story, with the ones a developer would search. */
const ISSUE_WORDS: Readonly<Record<number, readonly string[]>> = {
  4821: SCHEDULER_WORDS,
  4808: [
    'location',
    'gps',
    'android',
    'drift',
    'drifts',
    'offset',
    'positioning',
    'position',
    'coordinates',
    'cell',
    'tower',
    'device',
    'devices',
    'wrong',
    'inaccurate',
  ],
};

const CODE_WORDS = SCHEDULER_WORDS;

const STOP_WORDS: ReadonlySet<string> = new Set([
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'for',
  'in',
  'is',
  'it',
  'not',
  'of',
  'on',
  'or',
  'the',
  'to',
  'with',
]);

/**
 * Whether a search finds a record with these words: as on GitHub, every term of the search must be among them, so a
 * search for another problem that shares one word (a timezone in a scheduled task) finds nothing. Single characters
 * left by splitting (the 8 of "8 hours", the digits of a version) and words such as "to" are not terms.
 */
function matches(q: string, words: readonly string[] | undefined): boolean {
  if (!words) return false;
  const terms = q
    .toLowerCase()
    .split(/[^a-z0-9]+/u)
    .filter((term) => term.length > 1 && !STOP_WORDS.has(term));
  return terms.length > 0 && terms.every((term) => words.includes(term));
}

const DEMO_THREADS: readonly GithubThread[] = [
  {
    ref: `${DEMO_GITHUB_REPO}#4821`,
    title: DEMO_ISSUE_HITS[0].title,
    state: 'closed',
    pull: false,
    merged: false,
    url: demoUrl('issues/4821'),
    body: 'Since 3.2.3 every cron trigger runs twice at its scheduled time, also on a single instance. Restarting does not help.',
    labels: ['bug', 'scheduler'],
    comments: [
      {
        author: 'zhou-yan',
        at: '2026-11-11T02:00:00Z',
        body: 'Reproduced: the triggers are registered once at boot and again when the plugin loads.',
      },
      {
        author: 'zhou-yan',
        at: '2026-11-12T09:30:00Z',
        body: 'Fixed by #4824, released in v3.2.4.',
      },
    ],
    linkedPulls: [
      {
        ref: `${DEMO_GITHUB_REPO}#4824`,
        title: 'fix(scheduler): register cron triggers once',
        state: 'closed',
        merged: true,
        url: demoUrl('pull/4824'),
      },
    ],
    closedBy: {
      repo: DEMO_GITHUB_REPO,
      sha: '9f3c2a1b7d4e',
      url: demoUrl('commit/9f3c2a1b7d4e'),
    },
  },
  {
    ref: `${DEMO_GITHUB_REPO}#4808`,
    title: DEMO_ISSUE_HITS[1].title,
    state: 'open',
    pull: false,
    merged: false,
    url: demoUrl('issues/4808'),
    body: 'Some Android devices return the cell tower location instead of GPS, so check-in fails.',
    labels: ['bug', 'mobile'],
    comments: [],
    linkedPulls: [],
    closedBy: null,
  },
];

const DEMO_RELEASES: readonly GithubRelease[] = [
  {
    tag: 'v3.2.5',
    name: 'v3.2.5',
    prerelease: false,
    publishedAt: '2026-11-15T08:00:00Z',
    url: demoUrl('releases/tag/v3.2.5'),
    notes:
      '### Bug fixes\n- List API no longer returns duplicate records across pages when sorting by a non-unique field (#4836)',
  },
  {
    tag: 'v3.2.4',
    name: 'v3.2.4',
    prerelease: false,
    publishedAt: '2026-11-12T10:00:00Z',
    url: demoUrl('releases/tag/v3.2.4'),
    notes:
      '### Bug fixes\n- Scheduled jobs no longer fire twice after an upgrade (#4824)\n- Export writes a UTF-8 BOM so Excel shows Chinese column names (#4790)',
  },
  {
    tag: 'v3.2.3',
    name: 'v3.2.3',
    prerelease: false,
    publishedAt: '2026-11-05T10:00:00Z',
    url: demoUrl('releases/tag/v3.2.3'),
    notes: '### Features\n- Workflow HTTP requests take a retry count',
  },
];

/** Each commit with the index of the release that shipped it in `DEMO_RELEASES`. */
const DEMO_COMMITS = [
  {
    release: 1,
    sha: '9f3c2a1b7d4e',
    title: 'fix(scheduler): register cron triggers once (#4824)',
    url: demoUrl('commit/9f3c2a1b7d4e'),
  },
  {
    release: 1,
    sha: '3b8e1f0c2a9d',
    title: 'fix(export): write a UTF-8 BOM (#4790)',
    url: demoUrl('commit/3b8e1f0c2a9d'),
  },
  {
    release: 0,
    sha: 'c41d7e9a0b25',
    title: 'fix(list): sort by primary key after a non-unique field (#4836)',
    url: demoUrl('commit/c41d7e9a0b25'),
  },
] as const;

const DEMO_CODE_HIT: GithubCodeHit = {
  repo: DEMO_GITHUB_REPO,
  path: 'packages/core/server/src/scheduler/register.ts',
  url: demoUrl('blob/main/packages/core/server/src/scheduler/register.ts'),
  fragments: [
    'export function registerTriggers(app) {\n  if (registered.has(app)) return;\n  registered.add(app);',
  ],
};

const DEMO_FILE = `// Registers the cron triggers of every schedule once per application.
const registered = new WeakSet();

export function registerTriggers(app) {
  if (registered.has(app)) return;
  registered.add(app);
  for (const schedule of app.schedules) app.cron.add(schedule.expression, schedule.run);
}
`;
