import type { AppConfigFactory } from '@nocobase/app-server/config';
import { apiKey } from '@nocobase/app-plugin-api-keys/server';
import {
  defineAuthConfig,
  type AuthConfig,
} from '@nocobase/app-plugin-authentication/server';
import { bearer, deviceAuthorization, username } from 'better-auth/plugins';

import manifest from '../../package.json' with { type: 'json' };
import { portalAccountGuard } from '../support/portal-guard.js';

/**
 * The command-line clients that may sign in through the browser (`deviceAuthorization()`): reads this application's
 * `nocobase.cli.auth.clientId` from `package.json` (`nocobase-cli` by default). Add any extra client ids here.
 */
const configuredClientId = manifest.nocobase?.cli?.auth?.clientId;
const CLI_CLIENT_IDS: readonly string[] = [
  ...new Set([
    ...(typeof configuredClientId === 'string' && configuredClientId.trim()
      ? [configuredClientId.trim()]
      : []),
    'nocobase-cli',
  ]),
];

// Select a named sender with passwordReset.mailer; defineAuthConfig retains AUTH_EMAIL_* for legacy inline senders.
// Automatic recovery requires passwordReset.enabled: true; leave the switch absent for custom callback compatibility.
const auth: AppConfigFactory<AuthConfig> = defineAuthConfig({
  fields: {
    'passwordReset.mailer': {
      type: 'string',
      references: 'mailers',
      description: 'Name of an application mailer.',
    },
  },
  defaults: {
    plugins: [
      username({ displayUsername: false }),
      // Before apiKey(): customer portal accounts manage no keys and approve no device sign-ins.
      portalAccountGuard(),
      apiKey(),
      // A CLI signs in through the browser (RFC 8628): it shows a code the person approves on `/device`, below the
      // application's base path, and receives a session token it sends as `Authorization: Bearer` (`bearer()`).
      deviceAuthorization({
        verificationUri: '/device',
        expiresIn: '10m',
        interval: '5s',
        validateClient: (clientId) => CLI_CLIENT_IDS.includes(clientId),
      }),
      bearer(),
    ],
    // No self-registration: administrators create staff accounts in user management, and staff give customers a
    // portal account on their contact. The value is published to the browser, which hides the sign-up link and turns
    // /register back to /login; set it to false (here or in config.yml) to open registration again.
    emailAndPassword: { enabled: true, autoSignIn: false, disableSignUp: true },
    session: { storeSessionInDatabase: true },
    account: { encryptOAuthTokens: true },
  },
});

export default auth;
