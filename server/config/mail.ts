import {
  DEFAULT_MAIL_CONFIG,
  mailConfig,
} from '@nocobase/app-plugin-mail/server';
import { defineAppConfig, envBoolean } from '@nocobase/app-server/config';

// Mail's defaults, but a sign-in at a mail provider (Microsoft 365 or Google) returns to the new support mailbox page
// rather than the root, so the mailbox carries on with the account it connected. The configuration file or
// MAIL_OAUTH_RETURN_URL still overrides it: Mail's environment rules are kept.
export default defineAppConfig({
  defaults: {
    ...DEFAULT_MAIL_CONFIG,
    allowPrivateRelays: false,
    oauthReturnUrl: '/settings/support-mailboxes/new',
  },
  env: {
    ...mailConfig.rules?.env,
    SUPPORT_MAIL_ALLOW_PRIVATE_RELAYS: envBoolean('allowPrivateRelays', {
      description:
        'Allow IMAP and SMTP relays on private IPv4 and unique local IPv6 networks.',
      required: false,
    }),
  },
  // The mail servers set up in Support settings are merged into `mail.providers` while the application runs
  // (`server/providers/support-mail/servers.ts`) and reloaded at once; every other Mail setting still waits for a
  // restart, as Mail declares no rules of its own.
  apply: { '*': 'restart', 'providers.**': 'live' },
});
