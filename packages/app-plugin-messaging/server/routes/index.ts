import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
  type AppRouteContribution,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';

import { messagingToken } from '../tokens.js';
import { createChatsRoutes } from './chats.js';

// Every route installs its own authentication and the `connections` settings check, since chats show on a connection's
// page.
export const messagingApiRoutes: AppApiRouteContribution<AppPluginApplication> =
  defineApiRoutes(({ container }) => {
    const router = new Hono();
    router.route(
      '/',
      createChatsRoutes({
        authenticate: container.resolve(authenticationToken).required(),
        authorization: container.resolve(authorizationToken).middleware(),
        service: () => container.resolve(messagingToken),
      }),
    );
    return router;
  });

const routes: readonly AppRouteContribution<AppPluginApplication>[] = [
  messagingApiRoutes,
];

export default routes;
