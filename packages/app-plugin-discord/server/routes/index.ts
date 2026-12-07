import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
  type AppRouteContribution,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';

import { discordToken } from '../tokens.js';
import { createDiscordRoutes } from './discord.js';

// Every route installs its own authentication and the `connections` settings check. Connection settings themselves go
// through the Connections plugin's routes.
export const discordApiRoutes: AppApiRouteContribution<AppPluginApplication> =
  defineApiRoutes(({ container }) => {
    const router = new Hono();
    router.route(
      '/',
      createDiscordRoutes({
        authenticate: container.resolve(authenticationToken).required(),
        authorization: container.resolve(authorizationToken).middleware(),
        service: () => container.resolve(discordToken),
      }),
    );
    return router;
  });

const routes: readonly AppRouteContribution<AppPluginApplication>[] = [
  discordApiRoutes,
];

export default routes;
