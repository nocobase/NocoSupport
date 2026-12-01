import type { SetupCopy, SetupGroup, SetupStep } from './setup-guide.js';

// The steps each channel and integration takes on the platform it connects to, in the order they are done there: the
// words in the locale files (`setupGuide.<name>.<step>`), the console's address and the names to enter verbatim here. A
// name given with a note key says what it is for, in `setupGuide.<name>.notes.<note>`.
// Menu names follow each platform's console as it reads; docs/support-*.md say the same for administrators.
// A step with an address names the page in its words and puts `{link}` right after that name, where the link shows.

type Translate = (key: string, options?: Record<string, unknown>) => string;

const steps = (
  t: Translate,
  name: string,
  list: readonly (
    | string
    | {
        readonly key: string;
        readonly link?: string;
        readonly copy?: readonly (
          string | { readonly value: string; readonly note: string }
        )[];
        /** A text to paste whole, its copy button named by `setupGuide.<name>.<label>`. */
        readonly block?: { readonly value: string; readonly label: string };
      }
  )[],
): SetupStep[] =>
  list.map((item) => {
    const step = typeof item === 'string' ? { key: item } : item;
    const copy = step.copy?.map((entry): SetupCopy =>
      typeof entry === 'string'
        ? { value: entry }
        : {
            value: entry.value,
            note: t(`setupGuide.${name}.notes.${entry.note}`),
          },
    );
    return {
      text: t(`setupGuide.${name}.${step.key}`),
      ...(step.link ? { link: step.link } : {}),
      ...(copy ? { copy } : {}),
      ...(step.block
        ? {
            block: {
              value: step.block.value,
              label: t(`setupGuide.${name}.${step.block.label}`),
            },
          }
        : {}),
    };
  });

/** The app on the Feishu Open Platform, then each customer's group. */
export function feishuSteps(
  t: Translate,
  domain: 'feishu' | 'lark',
): SetupGroup[] {
  const app = steps(t, 'feishu', [
    {
      key: 'create',
      link:
        domain === 'lark'
          ? 'https://open.larksuite.com/app'
          : 'https://open.feishu.cn/app',
    },
    'bot',
    {
      key: 'scopes',
      copy: [
        { value: 'im:message.group_at_msg:readonly', note: 'mentions' },
        { value: 'im:message:send_as_bot', note: 'reply' },
        { value: 'im:chat:readonly', note: 'groupName' },
        { value: 'im:message.group_msg', note: 'threads' },
        { value: 'im:resource', note: 'sendFiles' },
        { value: 'im:message:readonly', note: 'keepFiles' },
      ],
    },
    'credentials',
    {
      key: 'events',
      copy: [
        { value: 'im.message.receive_v1', note: 'receive' },
        { value: 'im.chat.member.bot.added_v1', note: 'botAdded' },
        { value: 'im.chat.disbanded_v1', note: 'disbanded' },
        { value: 'im.chat.member.bot.deleted_v1', note: 'botRemoved' },
        { value: 'im.chat.updated_v1', note: 'chatUpdated' },
      ],
    },
    'publish',
  ]);
  return [
    { title: t('setupGuide.feishu.appTitle'), steps: app },
    ...feishuGroupSteps(t),
  ];
}

/** Each customer's group: on the settings page after the app, and on the Feishu groups page on its own. */
export function feishuGroupSteps(t: Translate): SetupGroup[] {
  return [
    {
      title: t('setupGuide.feishu.groupTitle'),
      steps: steps(t, 'feishu', ['createGroup', 'group', 'bind', 'invite']),
    },
  ];
}

/**
 * The Slack app as one manifest, pasted when it is created: Socket Mode, so no public address is needed, and the bot's
 * scopes and events. The history scopes and the message events let a customer reply in a ticket's thread without
 * mentioning the bot; the channel and user reads name the channel and who wrote; the file scopes keep a customer's files on
 * the ticket and send a reply's files into the thread. The channel events keep the list in
 * step: the bot removed, or the channel archived or deleted, takes it off; a rename renames it (`SLACK_CHANNEL_EVENTS`
 * in `@nocobase/app-plugin-slack`, whose connection form shows its own copy). docs/support-slack.md lists the same.
 */
export const SLACK_MANIFEST = JSON.stringify(
  {
    display_information: { name: 'NocoSupport' },
    features: {
      bot_user: { display_name: 'NocoSupport', always_online: true },
    },
    oauth_config: {
      scopes: {
        bot: [
          'app_mentions:read',
          'chat:write',
          'channels:read',
          'groups:read',
          'users:read',
          'channels:history',
          'groups:history',
          'files:read',
          'files:write',
        ],
      },
    },
    settings: {
      event_subscriptions: {
        bot_events: [
          'app_mention',
          'message.channels',
          'message.groups',
          'channel_left',
          'group_left',
          'channel_archive',
          'group_archive',
          'channel_deleted',
          'group_deleted',
          'channel_rename',
          'group_rename',
        ],
      },
      socket_mode_enabled: true,
      org_deploy_enabled: false,
      token_rotation_enabled: false,
    },
  },
  null,
  2,
);

/**
 * How a customer's own system uses the API channel, for whoever hands its developers the key: the address and the two
 * headers to copy, a request to try, and where every field is documented. `base` is this application's address with
 * its base path, so what is copied works as it is.
 */
export function apiSteps(t: Translate, base: string): SetupStep[] {
  const api = `${base}/api/integration`;
  return steps(t, 'api', [
    'key',
    { key: 'call', copy: [api, 'x-api-key', 'Idempotency-Key'] },
    {
      key: 'ticket',
      copy: [`POST ${api}/tickets`],
      block: {
        label: 'example',
        value: [
          `curl -X POST "${api}/tickets" \\`,
          '  -H "x-api-key: $KEY" \\',
          '  -H "Idempotency-Key: $(($(date +%s) * 1000)).$(uuidgen | tr A-Z a-z)" \\',
          '  -H "content-type: application/json" \\',
          `  -d '{"title":"Printer is down","description":"Third floor","contactEmail":"sam@example.com","contactName":"Sam Lee","externalId":"ERP-2001"}'`,
        ].join('\n'),
      },
    },
    {
      key: 'messages',
      copy: [
        `GET ${api}/tickets/{id}/messages`,
        `POST ${api}/tickets/{id}/messages`,
      ],
    },
    { key: 'files', copy: [`POST ${api}/files`] },
    'limits',
    'webhook',
    { key: 'docs', link: `${base}/api/swagger` },
  ]);
}

/** The Slack app, then each customer's channel, as Feishu's guide goes. */
export function slackSteps(t: Translate): SetupGroup[] {
  return [
    {
      title: t('setupGuide.slack.appTitle'),
      steps: steps(t, 'slack', [
        {
          key: 'create',
          link: 'https://api.slack.com/apps',
          block: { value: SLACK_MANIFEST, label: 'manifest' },
        },
        { key: 'appToken', copy: ['connections:write'] },
        'install',
      ]),
    },
    {
      title: t('setupGuide.slack.channelTitle'),
      steps: steps(t, 'slack', ['createChannel', 'channel', 'bind', 'invite']),
    },
  ];
}

export function whatsappSteps(t: Translate): SetupStep[] {
  return steps(t, 'whatsapp', [
    { key: 'create', link: 'https://developers.facebook.com/apps' },
    'ids',
    {
      key: 'token',
      link: 'https://business.facebook.com/settings',
      copy: [
        'business_management',
        'whatsapp_business_management',
        'whatsapp_business_messaging',
      ],
    },
    'secret',
    'save',
    { key: 'webhook', copy: ['messages'] },
    'live',
  ]);
}

export function discordSteps(t: Translate): SetupStep[] {
  return steps(t, 'discord', [
    { key: 'create', link: 'https://discord.com/developers/applications' },
    'token',
    'intent',
    'save',
    'invite',
    'channel',
  ]);
}

export function teamsSteps(t: Translate): SetupStep[] {
  return steps(t, 'teams', [
    {
      key: 'create',
      link: 'https://portal.azure.com/#create/Microsoft.AzureBot',
    },
    'channel',
    'secret',
    'save',
    'endpoint',
    'package',
    'siteConsent',
    'siteGrant',
    'filePackage',
  ]);
}

export function wechatSteps(t: Translate): SetupStep[] {
  return steps(t, 'wechat', [
    {
      key: 'api',
      link: 'https://work.weixin.qq.com/wework_admin/frame',
    },
    'corpId',
    'secret',
    'save',
    'callback',
    'ip',
    'link',
  ]);
}

export function githubSteps(t: Translate): SetupStep[] {
  return steps(t, 'github', [
    {
      key: 'token',
      link: 'https://github.com/settings/personal-access-tokens/new',
    },
    'permissions',
    'organization',
    'save',
  ]);
}

export function linearSteps(t: Translate): SetupStep[] {
  return steps(t, 'linear', [
    { key: 'key', link: 'https://linear.app/settings/account/security' },
    'save',
  ]);
}

export function jiraSteps(t: Translate): SetupStep[] {
  return steps(t, 'jira', [
    {
      key: 'token',
      link: 'https://id.atlassian.com/manage-profile/security/api-tokens',
    },
    'site',
    'save',
  ]);
}

export function studioSteps(t: Translate): SetupStep[] {
  return steps(t, 'studio', ['key', 'server', 'save']);
}
