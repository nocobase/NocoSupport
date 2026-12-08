import type { Application } from '@nocobase/app-server/application';
import { databaseManagerToken } from '@nocobase/db';
import {
  type AppHttpMiddleware,
  defineHttpMiddleware,
} from '@nocobase/app-server/router';
import { isDemoMode } from '@nocobase/app-plugin-demo-mode/server';

const ACCOUNTS_PATH = /^\/api\/demoMode\/accounts\/?$/u;

/**
 * On a public demo deployment (Demo Mode, `.agents/rules/demo-data.md`), the header's account switcher lists staff only.
 * The plugin offers every enabled person account and has no option to leave some out, so its list is filtered here:
 * customer portal accounts (`supportCustomerAccounts`) are dropped. They can still be entered with a direct
 * `/demo-sign-in?as=<username>` link, which the plugin keeps answering.
 */
export function hideCustomerDemoAccounts(): AppHttpMiddleware<Application> {
  return defineHttpMiddleware({
    name: 'app/support-demo-accounts',
    register(router, app) {
      router.use('*', async (context, next) => {
        await next();
        if (
          context.req.method !== 'GET' ||
          !ACCOUNTS_PATH.test(context.req.path) ||
          context.res.status !== 200 ||
          !isDemoMode(app.container)
        )
          return;
        const body = (await context.res.clone().json()) as {
          data?: { username: string }[];
        };
        if (!Array.isArray(body.data)) return;
        const customers = await app.container
          .resolve(databaseManagerToken)
          .connection()
          .query.selectFrom('user')
          .innerJoin(
            'supportCustomerAccounts',
            'supportCustomerAccounts.userId',
            'user.id',
          )
          .select(['user.username', 'user.email'])
          .execute();
        const hidden = new Set(
          customers.flatMap((user) =>
            [user.username, user.email].filter(
              (name): name is string => typeof name === 'string' && !!name,
            ),
          ),
        );
        const headers = new Headers(context.res.headers);
        headers.delete('content-length');
        context.res = undefined;
        context.res = new Response(
          JSON.stringify({
            ...body,
            data: body.data.filter((account) => !hidden.has(account.username)),
          }),
          { status: 200, headers },
        );
      });
    },
  });
}
