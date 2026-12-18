import { apiClientToken } from '@nocobase/app-client';
import {
  AuthenticationProvider,
  authenticationClientToken,
  type AuthClient,
} from '@nocobase/app-plugin-authentication/client';
import {
  AuthorizationClient,
  authorizationClientToken,
  type AuthorizationSnapshot,
} from '@nocobase/app-plugin-authorization/client';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { clientFileRepositoryManagerToken } from '@nocobase/app-plugin-file/client';
import type { ReactElement } from 'react';
import { beforeEach } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import {
  NAVIGATION_COUNTS,
  type NavigationCountName,
} from '../../server/support/navigation-counts.js';
import zhCN from '../../client/locales/zh-CN.js';
import packageMetadata from '../../package.json' with { type: 'json' };
import { LocationProbe } from './location-probe.js';

// The customers pages in a test application: the real API client, translations, toaster and authorization client,
// a signed-in agent, and the API answered by the test. Each test lists the grants the agent holds.

beforeEach(() => window.sessionStorage.clear());

export const agent = { id: 'agent-1', name: 'Agent One' } as const;

export type Grants = Readonly<Record<string, readonly string[]>>;

/** `{ 'composite:support.companies': ['view'] }` as the snapshot `/authorization/permissions` answers. */
function snapshot(grants: Grants): AuthorizationSnapshot {
  return {
    unrestricted: false,
    permissions: Object.entries(grants).map(([key, actions]) => {
      const [type = '', ...id] = key.split(':');
      return { resource: { type, id: id.join(':') }, actions: [...actions] };
    }),
  };
}

/**
 * The sidebar's counts (`GET /supportNavigationCounts`) as the server reads them: each asked for is its own list's
 * request, answered by the test, and one that failed is left out.
 */
async function navigationCountsOf(
  call: ApiCall,
  api: (call: ApiCall) => unknown,
): Promise<{ data: Record<string, number> }> {
  const names = String(call.query?.names ?? '')
    .split(',')
    .filter(Boolean);
  const totals = await Promise.all(
    names.map(async (name) => {
      const source = NAVIGATION_COUNTS[name as NavigationCountName];
      const answer = (await api({
        ...call,
        path: source.path,
        query: { ...source.query, page: '1', pageSize: '1' },
      })) as { meta?: { total?: unknown } } | undefined;
      const total = answer?.meta?.total;
      return typeof total === 'number' ? [[name, total] as const] : [];
    }),
  );
  return { data: Object.fromEntries(totals.flat()) };
}

export async function renderSupport(
  ui: ReactElement,
  {
    route,
    grants,
    api,
    locale = 'en-US',
    onRequest,
    services: extraServices,
    files,
    plugins,
  }: {
    readonly route: string;
    readonly grants: Grants;
    readonly api: (call: ApiCall) => unknown;
    readonly locale?: 'en-US' | 'zh-CN' | 'ja-JP';
    /** Sees each request's URL and headers, such as the `Idempotency-Key` a write carries. */
    readonly onRequest?: (request: {
      readonly url: string;
      readonly method: string;
      readonly headers: Headers;
    }) => void;
    /** Client plugins whose views the page renders, for their translations and services. */
    readonly plugins?: Parameters<typeof renderWithApp>[1] extends infer O
      ? O extends { plugins?: infer P }
        ? P
        : never
      : never;
    /** The File Repository uploads go through; by default every upload succeeds. */
    readonly files?: ReturnType<typeof fakeFileRepositories>;
    /** Further services, such as a realtime client that opens no connection. */
    readonly services?: Parameters<typeof renderWithApp>[1] extends infer O
      ? O extends { services?: infer S }
        ? S
        : never
      : never;
  },
) {
  const answer = answerApi((call) => {
    if (call.method === 'GET' && call.path === 'authorization/permissions')
      return { data: snapshot(grants) };
    if (call.method === 'GET' && call.path === 'supportNavigationCounts')
      return navigationCountsOf(call, api);
    return api(call);
  });
  return renderWithApp(
    <AuthenticationProvider>
      {ui}
      <LocationProbe />
    </AuthenticationProvider>,
    {
      route,
      locale,
      plugins,
      namespace: packageMetadata.name,
      namespaces: {
        [packageMetadata.name]: {
          'en-US': async () => ({ default: enUS }),
          'zh-CN': async () => ({ default: zhCN }),
          'ja-JP': () => import('../../client/locales/ja-JP.js'),
        },
      },
      fetch: (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : undefined;
        onRequest?.({
          url: request ? request.url : String(input),
          method: (request?.method ?? init?.method ?? 'GET').toUpperCase(),
          headers: new Headers(request ? request.headers : init?.headers),
        });
        return answer(input, init);
      },
      services: (app) => {
        app.container.instance(authenticationClientToken, {
          getSession: async () => ({
            data: {
              user: { ...agent, email: 'agent@example.test' },
              session: { id: 'agent-session' },
            },
            error: null,
          }),
        } as unknown as AuthClient);
        app.container.singleton(
          authorizationClientToken,
          (resolver) =>
            new AuthorizationClient(resolver.resolve(apiClientToken)),
        );
        // Uploads (attachments): the File Repository, answering every upload with a record; a test that checks
        // uploads registers its own through `services`.
        app.container.instance(
          clientFileRepositoryManagerToken,
          (files ?? fakeFileRepositories()) as never,
        );
        extraServices?.(app);
      },
    },
  );
}

/** A JSON error answer in the standard body, as the server sends it. */
export function apiError(
  status: number,
  reason?: string,
  extra: Readonly<Record<string, unknown>> = {},
): Response {
  return Response.json(
    { error: { code: status, reason, message: 'refused', ...extra } },
    { status },
  );
}

let uploads = 0;

/** A File Repository whose uploads succeed at once with a record for the file, and whose deletes do nothing. */
export function fakeFileRepositories(
  uploadOne?: (file: File) => Promise<{ record: Record<string, unknown> }>,
) {
  return {
    repository: () => ({
      uploadOne:
        uploadOne === undefined
          ? async ({ file }: { file: File }) => {
              uploads += 1;
              const ext = file.name.split('.').pop() ?? '';
              return {
                record: {
                  id: `upload-${uploads}`,
                  filename: file.name,
                  ext,
                  mimeType: file.type || 'application/octet-stream',
                  size: file.size,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                  contentUrl: `/uploads/support/upload-${uploads}.${ext}`,
                  inline: false,
                },
                createdTargets: [],
              };
            }
          : ({ file }: { file: File }) => uploadOne(file),
      deleteOne: async () => ({}),
    }),
  };
}
