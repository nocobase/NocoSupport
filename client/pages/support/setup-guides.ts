import type { SetupStep } from './setup-guide.js';

// The steps each channel and integration takes on the platform it connects to, in the order they are done there: the
// words in the locale files (`setupGuide.<name>.<step>`), the console's address and the names to enter verbatim here.
// Menu names follow each platform's console as it reads; docs/support-*.md say the same for administrators.

type Translate = (key: string, options?: Record<string, unknown>) => string;

const steps = (
  t: Translate,
  name: string,
  list: readonly (
    | string
    | {
        readonly key: string;
        readonly link?: string;
        readonly copy?: readonly string[];
      }
  )[],
): SetupStep[] =>
  list.map((item) => {
    const step = typeof item === 'string' ? { key: item } : item;
    return {
      text: t(`setupGuide.${name}.${step.key}`),
      ...(step.link ? { link: step.link } : {}),
      ...(step.copy ? { copy: step.copy } : {}),
    };
  });

export function feishuSteps(
  t: Translate,
  domain: 'feishu' | 'lark',
): SetupStep[] {
  return steps(t, 'feishu', [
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
        'im:message.group_at_msg:readonly',
        'im:message:send_as_bot',
        'im:chat:readonly',
      ],
    },
    { key: 'threadScope', copy: ['im:message.group_msg'] },
    { key: 'fileScopes', copy: ['im:resource', 'im:message:readonly'] },
    'credentials',
    { key: 'events', copy: ['im.message.receive_v1'] },
    'publish',
    'group',
  ]);
}

export function slackSteps(t: Translate): SetupStep[] {
  return steps(t, 'slack', [
    { key: 'create', link: 'https://api.slack.com/apps' },
    { key: 'socket', copy: ['connections:write'] },
    {
      key: 'scopes',
      copy: [
        'app_mentions:read',
        'chat:write',
        'channels:read',
        'groups:read',
        'users:read',
      ],
    },
    { key: 'events', copy: ['app_mention'] },
    {
      key: 'threads',
      copy: [
        'channels:history',
        'groups:history',
        'message.channels',
        'message.groups',
      ],
    },
    'install',
    'channel',
  ]);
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
