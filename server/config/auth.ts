import type { AppConfigFactory } from '@nocobase/app-server/config';
import {
  defineAuthConfig,
  type AuthConfig,
} from '@nocobase/app-plugin-authentication/server';

import manifest from '../../package.json' with { type: 'json' };
import { portalAccountGuard } from '../support/portal-guard.js';

/**
 * The command-line clients that may sign in through the browser (the `device` authenticator): reads this application's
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
    // The ways to sign in, by name, as plain data: `config.yml` and environment variables change them, and
    // `enabled: false` turns one off. Keep a provider's secrets out of this file.
    authenticators: {
      username: { type: 'username', enabled: true, displayUsername: false },
      // Never `apiKey()` in `plugins`: the configuration copies it, which drops what ties Better Auth's own
      // `/api-key/create` to the key rules, so it would make keys the rules refuse (tests/server/api-key-rules.test.ts).
      'api-key': { type: 'api-key', enabled: true },
      // A code from an authenticator app after the password, for the people who set it up in Account and security. Off
      // until an administrator turns it on in System settings › Authentication.
      'two-factor': {
        type: 'two-factor',
        enabled: false,
        issuer: 'NocoSupport',
        trustDeviceDays: 30,
      },
      // A CLI signs in through the browser (RFC 8628): it shows a code the person approves on `/device`, below the
      // application's base path, and receives a session token it sends as `Authorization: Bearer` (`bearer`).
      device: {
        type: 'device-authorization',
        enabled: true,
        verificationUri: '/device',
        expiresIn: '10m',
        interval: '5s',
        clientIds: CLI_CLIENT_IDS,
      },
      bearer: { type: 'bearer', enabled: true },
    },
    // Application change: customer portal accounts manage no keys and approve no device sign-ins. Plugins listed here
    // come before the authenticators', so this refusal comes before the key plugin's own.
    plugins: [portalAccountGuard()],
    // No self-registration: administrators create staff accounts in user management, and staff give customers a
    // portal account on their contact. The value is published to the browser, which hides the sign-up link and turns
    // /register back to /login; set it to false (here or in config.yml) to open registration again.
    emailAndPassword: { enabled: true, autoSignIn: false, disableSignUp: true },
    session: { storeSessionInDatabase: true },
    account: { encryptOAuthTokens: true },
  },
});

export default auth;
