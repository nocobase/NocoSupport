import {
  DEFAULT_MAIL_CONFIG,
  mailConfig,
  type MailConfig,
} from '@nocobase/app-plugin-mail/server';
import {
  defineAppConfig,
  envBoolean,
  type AppConfigFactory,
  type ConfigValidator,
} from '@nocobase/app-server/config';

type SupportMailConfig = MailConfig & { readonly allowPrivateRelays: boolean };

// Mail's defaults, but a sign-in at a mail provider (Microsoft 365 or Google) returns to the new support mailbox page
// rather than the root, so the mailbox carries on with the account it connected. The configuration file or
// MAIL_OAUTH_RETURN_URL still overrides it: Mail's environment rules are kept.
const config: AppConfigFactory<SupportMailConfig> = defineAppConfig({
  // What the configuration tools know of a mail provider: its named entries and the fields of each type.
  ...mailConfig.rules,
  // Kept by name: a finished section holds its checks as `validators`, which a new definition does not read.
  validate: (mailConfig.rules?.validators ??
    []) as readonly ConfigValidator<SupportMailConfig>[],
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
  // The template's descriptions of the settings, for the configuration tools.
  fields: {
    ...mailConfig.rules?.fields,
    jobs: { references: 'jobs.backends' },
    'providers.*.enabled': { type: 'boolean', default: true },
    'providers.*.clientId': { required: true },
    'providers.*.clientSecret': { required: true },
    'providers.*.scopes': { type: 'array', advanced: true },
    'providers.*.tenant': { default: 'common' },
    'providers.*.pushTopicName': { advanced: true },
    'providers.*.pushLabelIds': { type: 'array', advanced: true },
    'providers.*.quota.projectId': { advanced: true },
    'providers.*.quota.unitsPerUserPerMinute': {
      type: 'number',
      advanced: true,
    },
    'providers.*.quota.unitsPerProjectPerMinute': {
      type: 'number',
      advanced: true,
    },
    'providers.*.authorizationEndpoint': { advanced: true },
    'providers.*.tokenEndpoint': { advanced: true },
    'providers.*.apiBaseUrl': { advanced: true },
    'providers.*.authorityBaseUrl': { advanced: true },
    'providers.*.graphBaseUrl': { advanced: true },
    'providers.*.imap.host': { required: true },
    'providers.*.imap.port': {
      type: 'number',
      required: true,
      default: 993,
    },
    'providers.*.imap.secure': {
      type: 'boolean',
      required: true,
      default: true,
    },
    'providers.*.imap.rejectUnauthorized': {
      type: 'boolean',
      default: true,
      advanced: true,
    },
    'providers.*.smtp.host': { required: true },
    'providers.*.smtp.port': {
      type: 'number',
      required: true,
      default: 465,
    },
    'providers.*.smtp.secure': {
      type: 'boolean',
      required: true,
      default: true,
    },
    'providers.*.smtp.rejectUnauthorized': {
      type: 'boolean',
      default: true,
      advanced: true,
    },
    'providers.*.sentCopyMode': {
      enum: ['server', 'client'],
      advanced: true,
    },
    'providers.*.sentFolder': { advanced: true },
    'providers.*.trashFolder': { advanced: true },
    'providers.*.draftsFolder': { advanced: true },
    'providers.*.password': { advanced: true },
  },
  // The mail servers set up in Support settings are merged into `mail.providers` while the application runs
  // (`server/providers/support-mail/servers.ts`) and reloaded at once; every other Mail setting still waits for a
  // restart.
  apply: { '*': 'restart', 'providers.**': 'live' },
});

export default config;
