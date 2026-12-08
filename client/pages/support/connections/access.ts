// Who may see what on the Connections page (`/settings/connections`). The page asks for no permission of its own:
// each connection is read under its own settings item, a group shows to whoever may read something in it, and the page
// says access is denied to one who may read nothing at all.

import { useCan } from '@nocobase/app-plugin-authorization/client';

/** One who may read a settings item. */
const readOf = (id: string) => ({
  resource: { type: 'settings', id },
  action: 'read',
});

/** Which of the systems tasks follow the viewer may read, each under its own settings item. */
export interface TaskIntegrationAccess {
  readonly pending: boolean;
  readonly any: boolean;
  readonly can: {
    readonly github: boolean;
    readonly linear: boolean;
    readonly jira: boolean;
    readonly studio: boolean;
  };
}

export function useTaskIntegrationAccess(): TaskIntegrationAccess {
  const github = useCan(readOf('support.github'));
  const linear = useCan(readOf('support.linear'));
  const jira = useCan(readOf('support.jira'));
  const studio = useCan(readOf('support.studio'));
  return {
    pending:
      github.isPending ||
      linear.isPending ||
      jira.isPending ||
      studio.isPending,
    any: github.can || linear.can || jira.can || studio.can,
    can: {
      github: github.can,
      linear: linear.can,
      jira: jira.can,
      studio: studio.can,
    },
  };
}

const CHANNEL_SETTINGS = {
  mail: 'support.mailboxes',
  api: 'support.apiClients',
  portal: 'support.workflows',
  feishu: 'support.feishu',
  slack: 'support.slack',
  whatsapp: 'support.whatsapp',
  discord: 'support.discord',
  teams: 'support.teams',
  wechat: 'support.wechat',
  form: 'support.webForm',
} as const;

type ChannelKey = keyof typeof CHANNEL_SETTINGS;

/** Which channels the viewer may read, each under its own settings item. */
export interface ChannelAccess {
  /** Still being asked. */
  readonly pending: boolean;
  /** At least one may be read: the group has something to show. */
  readonly any: boolean;
  readonly can: Readonly<Record<ChannelKey, boolean>>;
}

/** Asks for each channel's read permission; the Connections page shows the group to whoever holds one. */
export function useChannelAccess(): ChannelAccess {
  // One hook per channel, always in this order.
  const mail = useCan(readOf(CHANNEL_SETTINGS.mail));
  const api = useCan(readOf(CHANNEL_SETTINGS.api));
  const portal = useCan(readOf(CHANNEL_SETTINGS.portal));
  const feishu = useCan(readOf(CHANNEL_SETTINGS.feishu));
  const slack = useCan(readOf(CHANNEL_SETTINGS.slack));
  const whatsapp = useCan(readOf(CHANNEL_SETTINGS.whatsapp));
  const discord = useCan(readOf(CHANNEL_SETTINGS.discord));
  const teams = useCan(readOf(CHANNEL_SETTINGS.teams));
  const wechat = useCan(readOf(CHANNEL_SETTINGS.wechat));
  const form = useCan(readOf(CHANNEL_SETTINGS.form));
  const all = {
    mail,
    api,
    portal,
    feishu,
    slack,
    whatsapp,
    discord,
    teams,
    wechat,
    form,
  };
  const can = Object.fromEntries(
    Object.entries(all).map(([key, value]) => [key, value.can]),
  ) as Record<ChannelKey, boolean>;
  return {
    pending: Object.values(all).some((value) => value.isPending),
    any: Object.values(can).some(Boolean),
    can,
  };
}

/** Whether the viewer may see the push settings, where ticket events are posted to team chats, and change them. */
export interface NotificationAccess {
  readonly pending: boolean;
  readonly any: boolean;
  readonly editable: boolean;
}

export function useNotificationAccess(): NotificationAccess {
  const read = useCan(readOf('support.channelNotifications'));
  const update = useCan({
    resource: { type: 'settings', id: 'support.channelNotifications' },
    action: 'update',
  });
  return {
    pending: read.isPending || update.isPending,
    any: read.can,
    editable: update.can,
  };
}

/** What the agents may read from outside, and whether the viewer may see each: GitHub's settings, the knowledge base's page. */
export interface AgentSourceAccess {
  readonly pending: boolean;
  readonly any: boolean;
  readonly can: { readonly github: boolean; readonly documents: boolean };
}

export function useAgentSourceAccess(): AgentSourceAccess {
  const github = useCan(readOf('support.github'));
  // External documents sit with the knowledge base, under its page grant.
  const documents = useCan({
    resource: { type: 'page', id: 'knowledge' },
    action: 'access',
  });
  return {
    pending: github.isPending || documents.isPending,
    any: github.can || documents.can,
    can: { github: github.can, documents: documents.can },
  };
}
