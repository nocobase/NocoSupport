// Writes the demo dataset's story through the support feature's own services: accounts through user management,
// tickets, tasks and approvals created and moved through their lifecycles on a runtime whose clock the story sets,
// timeline entries through `appendEntry`, SLA timers through the same functions the entries route uses. Every record
// it creates is tracked (`supportDemoRecords`) in the transaction that creates it, so removal finds exactly them.

import { randomUUID } from 'node:crypto';
import { DEMO_DISCORD_BOT_ID } from '../../providers/support-discord/demo-gateway.js';
import { supportDiscordApp } from '../discord-connection.js';

import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import type { Knowledge } from '@nocobase/app-plugin-knowledge/server/tokens';
import type { UserManagementService } from '@nocobase/app-plugin-users/server/tokens';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import {
  LifecycleError,
  type LifecycleRuntime,
  SYSTEM_ACTOR,
} from '@nocobase/lifecycle';

import {
  APPROVAL_LIFECYCLE,
  SubmitRefused,
} from '../../lifecycles/approvals.js';
import {
  DEMO_SLACK_BOT_ID,
  DEMO_SLACK_CHANNEL_ID,
} from '../../providers/support-slack/demo-gateway.js';
import { RULES_TABLE } from '../channel-notifications.js';
import { DEMO_FEISHU_BOT_OPEN_ID } from '../../providers/support-feishu/demo-gateway.js';
import { DEMO_TEAMS_BOT_ID } from '../../providers/support-teams/demo-gateway.js';
import { DEMO_WECHAT_KF_ID } from '../../providers/support-wechat/demo-gateway.js';
import { DEMO_WHATSAPP_PHONE_NUMBER_ID } from '../../providers/support-whatsapp/demo-gateway.js';
import { supportChannelApp } from '../channel-connection.js';
import { demoIssue } from '../../providers/support-github/demo-gateway.js';
import {
  writeDemoLink,
  writeFollowing as writeFollowingOn,
} from '../../providers/support-external/service.js';
import { demoJiraIssue } from '../../providers/support-jira/demo-gateway.js';
import { demoStudioIssue } from '../../providers/support-studio/demo-gateway.js';
import { demoLinearIssue } from '../../providers/support-linear/demo-gateway.js';

const GITHUB_PLATFORM = 'github';
const LINEAR_PLATFORM = 'linear';
const JIRA_PLATFORM = 'jira';
const STUDIO_PLATFORM = 'studio';
const GITHUB_NOT_FOUND = 'GITHUB_NOT_FOUND';
const LINEAR_NOT_FOUND = 'LINEAR_NOT_FOUND';
const JIRA_NOT_FOUND = 'JIRA_NOT_FOUND';
const STUDIO_NOT_FOUND = 'STUDIO_NOT_FOUND';
import { TASK_LIFECYCLE } from '../../lifecycles/tasks.js';
import { TICKET_LIFECYCLE } from '../../lifecycles/tickets.js';
import { createApproval, submitApproval } from '../approvals.js';
import { markCustomerAccount, syncPortalAccount } from '../portal.js';
import { storeCompanyLogo } from '../files.js';
import { recordEndedNextResponse } from '../next-responses.js';
import { slaOnCustomerMessage, slaOnReply, slaSchedule } from '../sla.js';
import { appendTaskEntry, createTask } from '../tasks.js';
import {
  IN_GROUP,
  noteGap,
  writeCustomerReplyOutcome,
  writeMaybeSame,
  writeInsightOutcome,
  writeSimilarOutcome,
} from '../agent-runs.js';
import { insightSubject } from '../../providers/support-agents/insight.js';
import { type AgentTrace, traceRead } from '../agent-trace.js';
import { applyTriage } from '../triage-apply.js';
import {
  slaPolicyOfRow,
  slaRecordOf,
  slaValues,
  aggregateInstant,
  sortableId,
  toDate,
} from '../ticket-rows.js';
import {
  appendEntry,
  createTicket,
  slaPolicyFor,
  updateTicketIf,
} from '../tickets.js';
import { customerStatus } from '../customer-status.js';
import { readSetting } from '../settings.js';
import { COMPANY_DAYS } from '../../providers/support-agents/investigation.js';
import { HELP_SPACE, INTERNAL_SPACE } from '../knowledge-spaces.js';
import {
  addDays,
  contactPhoneFields,
  localDate,
  normalizePhone,
} from '../values.js';
import type {
  DemoContent,
  DemoGrouping,
  DemoInsight,
  DemoLanguage,
  DemoBrief,
  DemoCustomerReply,
  DemoTranslatedPiece,
  DemoNoSimilar,
  DemoInvestigation,
  DemoStep,
  DemoTicket,
  DemoTriage,
  ServiceKey,
  StaffKey,
} from './content/index.js';
import {
  createDemoGroups,
  lastDemoMessageAt,
  type DemoChatThread,
  type DemoGroup,
  openedInChat,
  repliedInChat,
  repliedToChat,
  saidInChat,
} from './im.js';
import { storeDemoAttachments } from './files.js';
import { similarSubject } from '../../providers/support-agents/grouping.js';
import {
  OPENING,
  TITLE,
  writeTranslation,
} from '../../providers/support-agents/translate.js';
import {
  type DraftSource,
  withHelpLinks,
} from '../../providers/support-agents/draft.js';
import type { GapAdvice } from '../../providers/support-agents/gap-advice.js';
import { DEMO_LOGOS } from './logos.js';
import {
  addedByMail,
  createDemoMailbox,
  type DemoThread,
  importMails,
  openedByForm,
  openedByMail,
  recordSent,
} from './mail.js';
import { importFormRequests, openDemoWebForm } from './web-form.js';
import { type DemoEvalSet, importDemoEvaluations } from './evals.js';
import { importAgentBackground, turnDemoAgentsOn } from './agent-background.js';
import { WEBHOOK_EVENTS } from '../webhook-events.js';
import {
  DEMO_EMAIL_DOMAIN,
  isDemoEmail,
  SUPERVISOR_ROLE,
  track,
} from './records.js';

type Row = Record<string, unknown>;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MINUTES_HOUR = 60;
const MINUTES_DAY = 24 * MINUTES_HOUR;

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number'
      ? String(value)
      : '';

/**
 * Where the dataset's customers and team are, for a service with working hours: the Chinese story's in Shanghai, the
 * English story's in New York (Shanghai as well until 2026-12-09, which read wrong beside its American companies).
 */
const DEMO_TIMEZONE: Record<DemoLanguage, string> = {
  'zh-CN': 'Asia/Shanghai',
  'en-US': 'America/New_York',
};

/** A working day of the standard service's hours (09:00–18:00), in minutes. */
const MINUTES_WORKDAY = 9 * MINUTES_HOUR;

/**
 * The service hours and SLA targets (in minutes) a service the dataset creates gets: those of the example catalog
 * (`database/main/seeds/202610290002_support_services.ts`), so either source gives the same hours and targets. Its
 * warnings are round numbers of its own, easier to read in a demonstration than the seed's share of each target.
 */
const SERVICE_SETTINGS: Record<ServiceKey, Record<string, unknown>> = {
  // Only in the dataset: consultation with no targets, so its tickets show what an untracked SLA looks like.
  basic: {
    hoursMode: 'always',
    workDays: null,
    dayStart: null,
    dayEnd: null,
    timezone: null,
    warnPercent: 20,
    warnBefore: {
      urgent: { firstResponse: null, nextResponse: null, resolution: null },
      high: { firstResponse: null, nextResponse: null, resolution: null },
      normal: { firstResponse: null, nextResponse: null, resolution: null },
      low: { firstResponse: null, nextResponse: null, resolution: null },
    },
    targets: {
      urgent: { firstResponse: null, nextResponse: null, resolution: null },
      high: { firstResponse: null, nextResponse: null, resolution: null },
      normal: { firstResponse: null, nextResponse: null, resolution: null },
      low: { firstResponse: null, nextResponse: null, resolution: null },
    },
  },
  standard: {
    hoursMode: 'custom',
    workDays: [1, 2, 3, 4, 5],
    dayStart: '09:00',
    dayEnd: '18:00',
    timezone: 'Asia/Shanghai',
    warnPercent: 20,
    warnBefore: {
      urgent: {
        firstResponse: 15,
        nextResponse: 30,
        resolution: 2 * MINUTES_HOUR,
      },
      high: {
        firstResponse: 30,
        nextResponse: MINUTES_HOUR,
        resolution: 4 * MINUTES_HOUR,
      },
      normal: {
        firstResponse: MINUTES_HOUR,
        nextResponse: 2 * MINUTES_HOUR,
        resolution: 6 * MINUTES_HOUR,
      },
      low: {
        firstResponse: 2 * MINUTES_HOUR,
        nextResponse: 4 * MINUTES_HOUR,
        resolution: 8 * MINUTES_HOUR,
      },
    },
    targets: {
      urgent: {
        firstResponse: MINUTES_HOUR,
        nextResponse: 2 * MINUTES_HOUR,
        resolution: MINUTES_WORKDAY,
      },
      high: {
        firstResponse: 2 * MINUTES_HOUR,
        nextResponse: 4 * MINUTES_HOUR,
        resolution: 2 * MINUTES_WORKDAY,
      },
      normal: {
        firstResponse: 4 * MINUTES_HOUR,
        nextResponse: MINUTES_WORKDAY,
        resolution: 3 * MINUTES_WORKDAY,
      },
      low: {
        firstResponse: MINUTES_WORKDAY,
        nextResponse: 2 * MINUTES_WORKDAY,
        resolution: 5 * MINUTES_WORKDAY,
      },
    },
  },
  premium: {
    hoursMode: 'always',
    workDays: null,
    dayStart: null,
    dayEnd: null,
    timezone: null,
    warnPercent: 20,
    warnBefore: {
      urgent: { firstResponse: 10, nextResponse: 15, resolution: MINUTES_HOUR },
      high: {
        firstResponse: 15,
        nextResponse: 30,
        resolution: 4 * MINUTES_HOUR,
      },
      normal: {
        firstResponse: 30,
        nextResponse: MINUTES_HOUR,
        resolution: 8 * MINUTES_HOUR,
      },
      low: {
        firstResponse: MINUTES_HOUR,
        nextResponse: 2 * MINUTES_HOUR,
        resolution: 12 * MINUTES_HOUR,
      },
    },
    targets: {
      urgent: {
        firstResponse: 30,
        nextResponse: MINUTES_HOUR,
        resolution: 4 * MINUTES_HOUR,
      },
      high: {
        firstResponse: MINUTES_HOUR,
        nextResponse: 2 * MINUTES_HOUR,
        resolution: MINUTES_DAY,
      },
      normal: {
        firstResponse: 2 * MINUTES_HOUR,
        nextResponse: 4 * MINUTES_HOUR,
        resolution: 2 * MINUTES_DAY,
      },
      low: {
        firstResponse: 4 * MINUTES_HOUR,
        nextResponse: 8 * MINUTES_HOUR,
        resolution: 3 * MINUTES_DAY,
      },
    },
  },
};

/** A demo account as the status reports it. */
export interface DemoAccount {
  readonly userId: string;
  readonly username: string | null;
  readonly email: string;
  readonly name: string;
  /** `supervisor` or `agent` for a colleague, `customer` for a portal contact. */
  readonly role: 'supervisor' | 'agent' | 'customer';
}

/** The chat platforms whose demo connection is made through `chatConnections`. */
export type DemoChatPlatform = 'teams' | 'wechat' | 'whatsapp';

/** How the demo's connection of one chat platform is made, only where the installation has none. */
export interface DemoChatConnection {
  /**
   * The channel's own account the demo's connection needs, made outside any transaction (a disconnected connection's is
   * used again); null when there is already a connection or no master key.
   */
  readonly account: () => Promise<string | null>;
  /** Makes the demo's connection with that account through the connections service; its id, or null. */
  readonly connect: (input: {
    readonly serviceUserId: string;
    readonly botName: string;
  }) => Promise<string | null>;
  /** Says on the channel's settings when its demo chats were last written in, as the platform's last call would. */
  readonly heard?: (at: Date) => Promise<void>;
}

export interface DemoImportContext {
  readonly database: DatabaseManager;
  /** The person importing, named on the new Agent settings version. */
  readonly actorId: string;
  /** The lifecycles on the story's clock (`createClockedLifecycleRuntime`); `setClock` moves it. */
  readonly runtime: LifecycleRuntime;
  readonly setClock: (at: Date) => void;
  readonly users: UserManagementService;
  readonly accounts: UserAdministrationService;
  /** Takes the platform's default roles off a portal account just created, as the contacts route does. */
  readonly withoutRoles: (
    connection: DatabaseConnection,
    userId: string,
  ) => Promise<void>;
  /** Where the help and internal articles go, written as the demo's supervisor. */
  readonly knowledge: Knowledge;
  /** Starts a source's first sync in the background; absent, its schedule takes it up. */
  readonly startSource?: (sourceId: string) => Promise<unknown>;
  /** Support's connection on an issue tracker, which the demo's tasks follow issues through; absent, they follow none. */
  readonly issueConnectionId?: (platform: string) => string | null;
  /**
   * The version this installation runs of the summary skill (`ticket-brief`) when nobody has edited it, else null. The
   * story's summaries were written by runs of the shipped skill, so they are recorded as of this version: under the
   * number they were recorded with, an installation whose library has moved on would read them all as out of date
   * and write each again when it is opened. Absent or null, the recorded number stands.
   */
  readonly briefSkillVersion?: () => Promise<string | null>;
  /**
   * Every eval set as an evaluation started now would record it, for the earlier evaluations the Evaluations page
   * shows (`evals.ts`); absent, the demo writes none.
   */
  readonly evalSets?: () => Promise<readonly DemoEvalSet[]>;
  /**
   * Makes the demo's GitHub connection when the installation has none, through the connections service, outside the
   * import's transactions; its id, or nothing when one is there or none can be made. Absent, the demo's GitHub tasks
   * stand without a connection.
   */
  readonly githubConnection?: (
    connection: DatabaseConnection,
  ) => Promise<string | null>;
  /** The same for Linear (`SupportLinearService.createDemoConnection`). */
  readonly linearConnection?: (
    connection: DatabaseConnection,
  ) => Promise<string | null>;
  /** The same for Jira. */
  readonly jiraConnection?: (
    connection: DatabaseConnection,
  ) => Promise<string | null>;
  /** The same for NocoBase Studio. */
  readonly studioConnection?: (
    connection: DatabaseConnection,
  ) => Promise<string | null>;
  /**
   * The channel's own account the demo's Discord connection needs, made outside any transaction; absent when there
   * is already a connection or no master key.
   */
  readonly discordAccount?: () => Promise<string | null>;
  readonly discordConnection?: (
    connection: DatabaseConnection,
    input: { readonly serviceUserId: string; readonly botName: string },
  ) => Promise<string | null>;
  /** The corresponding Slack service account and connection. */
  readonly slackAccount?: () => Promise<string | null>;
  readonly slackConnection?: (
    connection: DatabaseConnection,
    input: {
      readonly serviceUserId: string;
      readonly botName: string;
      readonly teamName: string;
    },
  ) => Promise<string | null>;
  /** Microsoft Teams, WeCom customer service and WhatsApp, each made as Slack's is. */
  readonly chatConnections?: Readonly<
    Partial<Record<DemoChatPlatform, DemoChatConnection>>
  >;
  /** The corresponding Feishu service account, reused after disconnect. */
  readonly feishuAccount?: () => Promise<string | null>;
  /** Makes the demo's Feishu connection with that account, outside any transaction of the import's; its id, or nothing. */
  readonly feishuConnection?: (
    connection: DatabaseConnection,
    input: { readonly serviceUserId: string; readonly botName: string },
  ) => Promise<string | null>;
  /**
   * Issues the key of a demo API access for its service account and answers the key's id; its secret is never kept, so
   * the access is used by regenerating its key. Absent, the access stands without a key.
   */
  readonly apiKey?: (input: {
    readonly serviceUserId: string;
    readonly name: string;
    readonly actorId: string;
  }) => Promise<string | null>;
  /**
   * A new webhook signing secret for an access, sealed as a saved one is; nothing when the application has no master
   * keys, and the access then has no webhook.
   */
  readonly sealWebhookSecret?: (clientId: string) => string | null;
  readonly content: DemoContent;
  /** The import's moment: every time in the story is relative to it. */
  readonly now: Date;
  /** The application's public base path, which the pages a recorded note links to are under. */
  readonly basePath?: string;
  /** The help center's address, which a recorded reply links the articles it cites from; none without one. */
  readonly helpAddress?: string | null;
  /** Reports how far the import has got, 0 to 100, and keeps its heartbeat. */
  readonly progress: (percent: number) => Promise<void>;
  readonly warn: (message: string, details: Record<string, unknown>) => void;
}

export class DemoImportError extends Error {
  constructor(
    readonly reason: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * The database, letting the server answer what waits before each of the import's transactions. With a synchronous
 * driver (SQLite) every query of the import resolves at once, so the import, hundreds of transactions in a row, never
 * left the event loop: the page asking how far it had got, and every other request, waited until it was over. Only
 * between transactions: a request answered inside one would read, or write, through the import's connection.
 */
function yieldingBetweenTransactions(
  database: DatabaseManager,
): DatabaseManager {
  return new Proxy(database, {
    get(target, property) {
      if (property === 'transaction')
        return async (...args: Parameters<DatabaseManager['transaction']>) => {
          await new Promise<void>((resolve) => setImmediate(resolve));
          return target.transaction(...args);
        };
      const value: unknown = Reflect.get(target, property, target);
      return typeof value === 'function'
        ? (value as (...args: unknown[]) => unknown).bind(target)
        : value;
    },
  });
}

/** Imports the whole dataset; throws on the first failure, leaving what it created tracked for removal. */
export async function importDemo(
  input: DemoImportContext,
): Promise<DemoAccount[]> {
  const context: DemoImportContext = {
    ...input,
    database: yieldingBetweenTransactions(input.database),
  };
  const { database, content } = context;
  const background = await importAgentBackground(
    database.connection(),
    content.language,
    context.actorId,
  );
  if (background === 'stale')
    context.warn(
      'The demo Agent settings were not saved: settings changed.',
      {},
    );
  const staff = await createStaff(context);
  // Without an administrator to give them to, their tickets go to the demo's supervisor.
  const admin = await findAdministrator(context);
  staff.set('admin', admin ?? staff.get('supervisor')!);
  await context.progress(10);

  const { tags, services, companies, contacts, portalUsers, customers } =
    await createCustomers(context, staff);
  // Before the tickets: the email tickets came through it.
  const mailbox = await database.transaction((connection) =>
    createDemoMailbox(
      connection,
      content.mailbox,
      staff.get('supervisor')!.userId,
      context.now,
    ),
  );
  // The web form answers from it too: opened on it, with what it brought in beside its tickets.
  await database.transaction(async (connection) => {
    await openDemoWebForm(connection, mailbox, staff.get('admin')!.userId);
    await importFormRequests(connection, {
      requests: content.formRequests,
      now: context.now,
      staff,
    });
  });
  const threads = new Map<string, DemoThread>();

  // Before the tickets too: those from a group came through the Feishu connection, the demo's where there was none.
  const feishuAccount = context.feishuAccount
    ? await context.feishuAccount()
    : null;
  if (feishuAccount && context.feishuConnection) {
    // Made through the connections service, which writes outside any transaction of the import's.
    const id = await context.feishuConnection(database.connection(), {
      serviceUserId: feishuAccount,
      botName: content.feishu.botName,
    });
    if (id)
      await database.transaction((connection) =>
        track(connection, 'connections', [id]),
      );
  }
  const feishuApp = await supportChannelApp(database.connection(), 'feishu');
  const discordAccount = await context.discordAccount?.();
  if (discordAccount && context.discordConnection) {
    // Made through the connections service, which writes outside any transaction of the import's.
    const id = await context.discordConnection(database.connection(), {
      serviceUserId: discordAccount,
      ...content.discord,
    });
    if (id)
      await database.transaction((connection) =>
        track(connection, 'connections', [id]),
      );
  }
  const discordApp = await supportDiscordApp(database.connection());
  const slackAccount = await context.slackAccount?.();
  if (slackAccount && context.slackConnection) {
    // Made through the connections service, which writes outside any transaction of the import's.
    const id = await context.slackConnection(database.connection(), {
      serviceUserId: slackAccount,
      ...content.slack,
    });
    if (id)
      await database.transaction((connection) =>
        track(connection, 'connections', [id]),
      );
  }
  const slackApp = await supportChannelApp(database.connection(), 'slack');
  // The ticket push posts to the demo's Slack channel, only through the connection the demo made: one of the
  // installation's own is never given rules. Removal deletes them with that connection.
  if (slackApp?.botUserId === DEMO_SLACK_BOT_ID && content.channelPushes)
    await database.transaction(async (connection) => {
      for (const push of content.channelPushes!) {
        const at = hoursAgo(context, push.hoursAgo);
        await connection.query
          .insertInto(RULES_TABLE)
          .values({
            id: randomUUID(),
            event: push.event,
            connectionId: slackApp.id,
            channelId: DEMO_SLACK_CHANNEL_ID,
            delayMinutes: push.delayMinutes ?? null,
            enabled: push.enabled,
            createdAt: at,
            updatedAt: at,
          })
          .execute();
      }
    });
  const evalSets = (await context.evalSets?.()) ?? [];
  if (evalSets.length)
    await database.transaction((connection) =>
      importDemoEvaluations(
        connection,
        evalSets,
        staff.get('supervisor')!.userId,
        context.now,
      ),
    );
  // Teams, WeCom and WhatsApp the same way, each only where the installation has no connection of its own.
  const madeChats = new Set<DemoChatPlatform>();
  for (const platform of ['teams', 'wechat', 'whatsapp'] as const) {
    const made = context.chatConnections?.[platform];
    const serviceUserId = made ? await made.account() : null;
    if (!made || !serviceUserId) continue;
    // Made through the connections service, which writes outside any transaction of the import's.
    const id = await made.connect({
      serviceUserId,
      botName: content[platform].botName,
    });
    if (!id) continue;
    madeChats.add(platform);
    await database.transaction((connection) =>
      track(connection, 'connections', [id]),
    );
  }
  const teamsApp = await supportChannelApp(database.connection(), 'teams');
  const wechatApp = await supportChannelApp(database.connection(), 'wechat');
  const whatsappApp = await supportChannelApp(
    database.connection(),
    'whatsapp',
  );
  const groups = await database.transaction((connection) =>
    createDemoGroups(connection, {
      content,
      companies,
      contacts,
      now: context.now,
      bots: {
        discord: {
          openId: str(discordApp?.botUserId) || DEMO_DISCORD_BOT_ID,
          name: str(discordApp?.botName) || content.discord.botName,
        },
        slack: {
          openId: str(slackApp?.botUserId) || DEMO_SLACK_BOT_ID,
          name: str(slackApp?.botName) || content.slack.botName,
        },
        feishu: {
          openId: str(feishuApp?.botUserId) || DEMO_FEISHU_BOT_OPEN_ID,
          name: str(feishuApp?.botName) || content.feishu.botName,
        },
        // Teams names its bot `28:` and its app id; the demo's when the installation has a bot of its own too.
        teams: {
          openId: str(teamsApp?.settings.appId)
            ? `28:${str(teamsApp?.settings.appId)}`
            : DEMO_TEAMS_BOT_ID,
          name: str(teamsApp?.botName) || content.teams.botName,
        },
        // A person channel's customer writes to the account or number itself: nothing is mentioned there.
        wechat: {
          openId: DEMO_WECHAT_KF_ID,
          name: str(wechatApp?.botName) || content.wechat.botName,
        },
        whatsapp: {
          openId:
            str(whatsappApp?.settings.phoneNumberId) ||
            DEMO_WHATSAPP_PHONE_NUMBER_ID,
          name: str(whatsappApp?.botName) || content.whatsapp.botName,
        },
      },
    }),
  );
  // A ticket from a group is created by the channel's account, as the channel creates one; without a connection, by
  // the demo's supervisor.
  const chatActor = {
    discord: str(discordApp?.serviceUserId) || staff.get('supervisor')!.userId,
    feishu: str(feishuApp?.serviceUserId) || staff.get('supervisor')!.userId,
    slack: str(slackApp?.serviceUserId) || staff.get('supervisor')!.userId,
    teams: str(teamsApp?.serviceUserId) || staff.get('supervisor')!.userId,
    wechat: str(wechatApp?.serviceUserId) || staff.get('supervisor')!.userId,
    whatsapp:
      str(whatsappApp?.serviceUserId) || staff.get('supervisor')!.userId,
  };
  // The customers' own systems, before the tickets some of them created.
  const apiClients = await createDemoApiClients(context, companies, staff);
  await context.progress(25);

  const tickets = new Map<string, string>();
  // In the order they came in, so their numbers rise with time as an installation's do; the story is written in
  // another order. Tickets that came in at the same moment keep the story's.
  const arrived = [...content.tickets].sort(
    (a, b) => b.createdHoursAgo - a.createdHoursAgo,
  );
  for (const [index, ticket] of arrived.entries()) {
    const id = await database.transaction((connection) =>
      createDemoTicket(connection, context, ticket, {
        staff,
        tags,
        services,
        companies,
        contacts,
        portalUsers,
        mailbox,
        threads,
        groups,
        chatActor,
        apiClients,
      }),
    );
    tickets.set(ticket.key, id);
    await context.progress(
      25 + Math.round(((index + 1) / content.tickets.length) * 50),
    );
  }

  // A connection the demo made says it was last reached when its chats were last written in.
  for (const platform of madeChats) {
    const at = await lastDemoMessageAt(database.connection(), platform);
    if (at) await context.chatConnections?.[platform]?.heard?.(at);
  }
  await database.transaction((connection) =>
    writeDemoApiHistory(connection, context, apiClients),
  );
  await database.transaction((connection) =>
    leaveFewUnread(connection, context, contacts, portalUsers, [
      ...tickets.values(),
    ]),
  );
  await database.transaction((connection) =>
    importMails(connection, {
      mailbox,
      content,
      now: context.now,
      tickets,
      threads,
      staff,
    }),
  );

  // Made through the connections service, which writes outside any transaction of the import's.
  for (const make of [
    context.githubConnection,
    context.linearConnection,
    context.jiraConnection,
    context.studioConnection,
  ]) {
    const id = make ? await make(database.connection()) : null;
    if (id)
      await database.transaction((connection) =>
        track(connection, 'connections', [id]),
      );
  }
  const taskIds = new Map<string, string>();
  for (const task of content.tasks)
    await database.transaction(async (connection) => {
      const created = hoursAgo(context, task.createdHoursAgo);
      context.setClock(created);
      const ownerId = staff.get(task.owner)!.userId;
      const { id } = await createTask(
        connection,
        context.runtime,
        {
          title: task.title,
          description: task.description,
          ownerId,
          dueAt:
            task.dueHours === null
              ? null
              : new Date(context.now.getTime() + task.dueHours * HOUR),
          ticketIds: task.tickets
            .map((key) => tickets.get(key)!)
            .filter(Boolean),
        },
        staff.get(task.createdBy)!.userId,
        created,
      );
      await track(connection, 'tasks', [id]);
      taskIds.set(task.key, id);
      if (task.github || task.linear || task.jira || task.studio)
        await followDemoIssue(connection, context, id, task, created, ownerId);
      for (const note of task.notes)
        await appendTaskEntry(connection, {
          taskId: id,
          at: after(context, created, note.at),
          type: 'note',
          actorType: 'person',
          actorId: note.by ? staff.get(note.by)!.userId : ownerId,
          content: withMentions(note.text, staff),
        });
      if (task.doneAt !== undefined) {
        const done = after(context, created, task.doneAt);
        context.setClock(done);
        // A task on another platform completes as its issue is done there, by the system as a read would.
        const external = Boolean(
          task.github || task.linear || task.jira || task.studio,
        );
        await context.runtime.fire(
          TASK_LIFECYCLE,
          id,
          'complete',
          external
            ? { actor: SYSTEM_ACTOR, transaction: connection }
            : { actor: { id: ownerId }, manual: true, transaction: connection },
        );
        if (external)
          await connection.query
            .updateTable('issueLinks')
            .set({ closed: true, externalUpdatedAt: done, syncedAt: done })
            .where('subjectType', '=', 'task')
            .where('subjectId', '=', id)
            .execute();
      }
    });
  // After the tickets and the tasks with their links, which the card shows beside each ticket of the group.
  for (const grouping of content.groupings ?? [])
    await database.transaction((connection) =>
      recordGrouping(connection, context, grouping, tickets),
    );
  // Once every ticket is in, as the week it counts is all of them.
  const insight = content.insight;
  if (insight)
    await database.transaction((connection) =>
      recordInsight(connection, context, insight, tickets),
    );
  await context.progress(88);

  // The administrator becomes a supervisor before the approvals, which go to them as to one: an approval submitted to
  // someone the approvers setting does not name is refused. Late, still: their browser reads its permissions again the
  // moment their roles change, and every page they have open waits for the answer; made at the start, that wait lasted
  // the whole import.
  if (admin) await makeAdministratorSupervisor(context, admin.userId);
  for (const approval of content.approvals) await importApproval(approval);
  async function importApproval(
    approval: (typeof content.approvals)[number],
  ): Promise<void> {
    try {
      await importApprovalIn(approval);
    } catch (error: unknown) {
      // The installation's own approvers setting may not offer whom the story sends it to: left out, said so.
      if (!(error instanceof SubmitRefused)) throw error;
      context.warn(
        'A demo approval was left out: the approvers setting refused it.',
        {
          approval: approval.key,
        },
      );
    }
  }
  async function importApprovalIn(
    approval: (typeof content.approvals)[number],
  ): Promise<void> {
    await database.transaction(async (connection) => {
      const item = await connection.query
        .selectFrom('approvalItems')
        .select('id')
        .where('key', '=', approval.item)
        .where('enabled', '=', true)
        .executeTakeFirst();
      const ticketId = tickets.get(approval.ticket);
      if (!item || !ticketId) {
        context.warn('A demo approval was left out: its item is not in use.', {
          item: approval.item,
        });
        return;
      }
      const created = hoursAgo(context, approval.createdHoursAgo);
      context.setClock(created);
      const applicantId = staff.get(approval.applicant)!.userId;
      const approverId = staff.get(approval.approver)!.userId;
      const { id } = await createApproval(
        connection,
        context.runtime,
        {
          ticketId,
          itemId: str(item.id),
          amount: approval.amount,
          description: approval.description,
          approverId,
        },
        applicantId,
        created,
      );
      await track(connection, 'approvals', [id]);
      if (approval.outcome === 'draft') return;
      context.setClock(after(context, created, approval.submitAt ?? 0));
      await submitApproval(connection, context.runtime, id, applicantId, 1);
      if (approval.outcome === 'pending') return;
      context.setClock(after(context, created, approval.decideAt ?? 0));
      const decision =
        approval.outcome === 'approved'
          ? 'approve'
          : approval.outcome === 'rejected'
            ? 'reject'
            : 'withdraw';
      await context.runtime.fire(APPROVAL_LIFECYCLE, id, decision, {
        actor: { id: decision === 'withdraw' ? applicantId : approverId },
        manual: true,
        input: approval.comment ? { comment: approval.comment } : {},
        transaction: connection,
      });
    });
  }
  const articles = await importArticles(
    context,
    staff.get('supervisor')!.userId,
  );
  await importSources(context, staff.get('supervisor')!.userId);
  // Last of all, after whatever the tasks and approvals wrote on the timeline: an investigation's note reads as out
  // of date once a conversation entry, such as an approval submitted, comes after it, and a summary reads up to the
  // newest entry, the note included.
  const refs = await demoRefs(database.connection(), tickets, taskIds);
  const briefVersion = (await context.briefSkillVersion?.()) ?? null;
  for (const ticket of content.tickets) {
    const ticketId = tickets.get(ticket.key);
    if (!ticketId) continue;
    const { investigation, brief, noSimilar, customerReply } = ticket;
    // Here, with every ticket written, so the tickets it was compared with have their ids.
    if (noSimilar)
      await database.transaction(async (connection) => {
        const row = await ticketRow(connection, ticketId);
        await recordNoSimilar(connection, ticketId, noSimilar, {
          at: after(context, toDate(row.createdAt)!, noSimilar.at),
          compared: noSimilar.compared
            .map((key) => tickets.get(key))
            .filter((id): id is string => Boolean(id)),
          unsure: (noSimilar.unsure?.tickets ?? [])
            .map((key) => tickets.get(key))
            .filter((id): id is string => Boolean(id)),
        });
      });
    if (investigation)
      await database.transaction(async (connection) => {
        const row = await ticketRow(connection, ticketId);
        await recordInvestigation(
          connection,
          ticketId,
          {
            ...investigation,
            note: fillRefs(investigation.note, refs, context.basePath ?? ''),
          },
          {
            at: after(context, toDate(row.createdAt)!, investigation.at),
            companyId: str(row.companyId),
          },
        );
      });
    if (brief)
      await database.transaction((connection) =>
        recordBrief(connection, context, ticketId, {
          ...brief,
          summary: fillRefs(brief.summary, refs, null),
          skillVersion: briefVersion ?? brief.skillVersion,
        }),
      );
    if (customerReply)
      await database.transaction((connection) =>
        recordCustomerReply(
          connection,
          context,
          ticketId,
          {
            ...customerReply,
            ...(customerReply.advice
              ? {
                  advice: {
                    ...customerReply.advice,
                    reason: fillRefs(customerReply.advice.reason, refs, null),
                    outline: customerReply.advice.outline.map((item) =>
                      fillRefs(item, refs, null),
                    ),
                    unknowns: customerReply.advice.unknowns.map((item) =>
                      fillRefs(item, refs, null),
                    ),
                  },
                }
              : {}),
          },
          articles,
          staff.get('supervisor')!.userId,
        ),
      );
  }
  // Last: on while the story was written, the agents would have set to work on its tickets.
  if (
    (await turnDemoAgentsOn(database.connection(), context.actorId)) === 'stale'
  )
    context.warn('The demo did not turn the agents on: settings changed.', {});
  await context.progress(98);

  // Not the administrator: the status lists the demo's accounts, whose passwords it knows.
  return [...content.staff.map(({ key }) => staff.get(key)!), ...customers];
}

/**
 * The knowledge base the agents answer from, written as the demo's supervisor through the plugin. An article already
 * in its space by that title, as after an earlier import and removal, is brought up to date and out of the archive
 * rather than written twice.
 */
async function importArticles(
  context: DemoImportContext,
  supervisorId: string,
): Promise<Map<string, Omit<DraftSource, 'excerpt'>>> {
  const { docs } = context.knowledge;
  const reader = { userId: supervisorId };
  const imported = new Map<string, Omit<DraftSource, 'excerpt'>>();
  for (const space of [HELP_SPACE, INTERNAL_SPACE]) {
    const articles = context.content.articles.filter(
      (article) => article.space === space.scope,
    );
    if (!articles.length) continue;
    const tree = await docs.tree(reader, space, { archived: true });
    type Summary = (typeof tree.spaces)[number]['docs'][number];
    const all: Summary[] = [];
    const walk = (list: readonly Summary[]) => {
      for (const doc of list) {
        all.push(doc);
        walk((doc as { children?: readonly Summary[] }).children ?? []);
      }
    };
    for (const entry of tree.spaces) walk(entry.docs);
    for (const article of articles) {
      const found = all.find(
        (doc) => doc.title === article.title && doc.kind === 'article',
      );
      let id: string;
      if (found) {
        if (found.archivedAt) await docs.restore(reader, found.id);
        const current = await docs.get(reader, found.id);
        await docs.update(reader, found.id, {
          expectedVersion: current.version,
          content: article.content,
        });
        id = found.id;
      } else {
        const created = await docs.create(reader, {
          ...space,
          title: article.title,
          content: article.content,
        });
        id = created.id;
      }
      await context.database.transaction((connection) =>
        track(connection, 'knowledgeDocs', [id]),
      );
      const written = await docs.get(reader, id);
      imported.set(article.key, {
        docId: id,
        title: article.title,
        version: written.version,
        scope: space.scope,
      });
    }
  }
  return imported;
}

/**
 * The sites the agents answer the dataset's how-to questions from, as sources syncing as the demo's supervisor (who may
 * edit the knowledge base). One already kept for the same address and folders is used as it is and not tracked, so
 * removal leaves it; a new one is tracked and starts its first sync.
 */
async function importSources(
  context: DemoImportContext,
  supervisorId: string,
): Promise<void> {
  for (const source of context.content.sources) {
    const pathPrefix = source.pathPrefix ?? null;
    const existing = await context.database
      .connection()
      .query.selectFrom('supportKnowledgeSources')
      .select(['id', 'pathPrefix'])
      .where('url', '=', source.url)
      .execute();
    if (existing.some((row) => (row.pathPrefix ?? null) === pathPrefix))
      continue;
    const id = randomUUID();
    const now = new Date();
    await context.database.transaction(async (connection) => {
      await connection.query
        .insertInto('supportKnowledgeSources')
        .values({
          id,
          title: source.title,
          url: source.url,
          kind: source.kind,
          pathPrefix,
          excludePaths: null,
          frequency: source.frequency,
          enabled: true,
          folderId: null,
          authorId: supervisorId,
          status: 'idle',
          pageCount: 0,
          failedCount: 0,
          createdAt: now,
          updatedAt: now,
        })
        .execute();
      await track(connection, 'supportKnowledgeSources', [id]);
    });
    await context.startSource?.(id).catch((error: unknown) =>
      context.warn('The demo document source could not start syncing.', {
        sourceId: id,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }
}

/**
 * Makes a demo task follow its issue or pull request from its creation, as From an integration does, through the
 * GitHub service's own write, dated by the story; an issue out of reach leaves the task saying so.
 */
async function followDemoIssue(
  connection: DatabaseConnection,
  context: DemoImportContext,
  taskId: string,
  task: DemoContent['tasks'][number],
  created: Date,
  ownerId: string,
): Promise<void> {
  const row = await connection.repository('tasks').findOne({
    filter: { id: taskId },
  });
  const words = { title: task.title, body: task.description };
  const [platform, issue, lost, notFound] = task.studio
    ? ([
        STUDIO_PLATFORM,
        demoStudioIssue(task.studio.number, words, { updatedAt: created }),
        task.studio.lost,
        STUDIO_NOT_FOUND,
      ] as const)
    : task.jira
      ? ([
          JIRA_PLATFORM,
          demoJiraIssue(task.jira.number, words, { updatedAt: created }),
          task.jira.lost,
          JIRA_NOT_FOUND,
        ] as const)
      : task.linear
        ? ([
            LINEAR_PLATFORM,
            demoLinearIssue(task.linear.number, words, { updatedAt: created }),
            task.linear.lost,
            LINEAR_NOT_FOUND,
          ] as const)
        : ([
            GITHUB_PLATFORM,
            demoIssue(task.github!.number, words, {
              pull: task.github!.pull,
              updatedAt: created,
            }),
            task.github!.lost,
            GITHUB_NOT_FOUND,
          ] as const);
  const assignee = (task.studio ?? task.jira ?? task.linear ?? task.github)
    ?.assignee;
  const connectionId = context.issueConnectionId?.(platform);
  if (!connectionId) return;
  const following = { ...issue, assignee: assignee ?? null };
  await writeDemoLink(connection, {
    platform,
    connectionId,
    taskId,
    issue: following,
    at: created,
    ...(lost ? { lost: notFound, lostAt: context.now } : {}),
  });
  await writeFollowingOn(
    connection,
    platform,
    row!,
    following,
    created,
    ownerId,
  );
}

function hoursAgo(context: DemoImportContext, hours: number): Date {
  return new Date(context.now.getTime() - hours * HOUR);
}

/**
 * A comment's `@{agentA}` as the comment box writes a mention, `[@Name](mention://user/<id>)`, so it reads as one and
 * tells that colleague (`taskEntryNotices`).
 */
function withMentions(text: string, staff: Map<StaffKey, DemoAccount>): string {
  return text.replace(/@\{(\w+)\}/gu, (token, key: string) => {
    const person = staff.get(key as StaffKey);
    return person
      ? `[@${person.name}](mention://user/${encodeURIComponent(person.userId)})`
      : token;
  });
}

/** A demo company's revenue currency by its country; one not listed is in US dollars. */
const REVENUE_CURRENCIES: Readonly<Record<string, string>> = {
  CN: 'CNY',
  US: 'USD',
  GB: 'GBP',
  CA: 'CAD',
  AU: 'AUD',
  SG: 'SGD',
};

/** `hours` after `from`, never after the import itself: the story never runs into the future. */
function after(context: DemoImportContext, from: Date, hours: number): Date {
  const at = from.getTime() + hours * HOUR;
  return new Date(Math.min(at, context.now.getTime() - 60_000));
}

// Accounts.

/**
 * A demo account's password: its address before the `@` followed by `123`, as NocoCRM's demo accounts have it, so
 * whoever imported the dataset can sign in as anyone in it without looking it up. Demo accounts are disabled when the
 * dataset is removed.
 */
export function demoPasswordOf(email: string): string {
  return `${email.slice(0, email.indexOf('@'))}123`;
}

async function userByEmail(
  connection: DatabaseConnection,
  email: string,
): Promise<Row | undefined> {
  return connection.query
    .selectFrom('user')
    .select(['id', 'email', 'username', 'disabledAt'])
    .where('email', '=', email)
    .where('deletedAt', 'is', null)
    .executeTakeFirst();
}

/**
 * The installation's first administrator, who whoever imports the dataset is likely to be signed in as. Six tickets and
 * four tasks go to them, and at the end they are made a supervisor too (`makeAdministratorSupervisor`).
 */
async function findAdministrator(
  context: DemoImportContext,
): Promise<DemoAccount | undefined> {
  const { items } = await context.users.list({
    roleScope: 'app',
    role: 'root',
    status: 'enabled',
    sort: 'name',
    pageSize: 1,
  });
  const admin = items[0];
  if (!admin) return undefined;
  return {
    userId: admin.id,
    username: admin.username ?? null,
    email: admin.email,
    name: admin.name,
    role: 'supervisor',
  };
}

/**
 * Makes the administrator a supervisor too, so the views and the tickets the dataset gives them read as a supervisor's.
 * Tracked only when the import is what made them one, so removal takes back exactly that.
 */
async function makeAdministratorSupervisor(
  context: DemoImportContext,
  adminId: string,
): Promise<void> {
  await context.database.transaction(async (connection) => {
    const users = context.users.withConnection(connection);
    const admin = await users.get(adminId);
    if (!admin) return;
    const roles = [admin.roleScopes.app ?? []].flat();
    if (roles.includes(SUPERVISOR_ROLE)) return;
    await users.replaceRoleScope(admin.id, 'app', [...roles, SUPERVISOR_ROLE]);
    await track(connection, 'supervisorRole', [admin.id]);
  });
}

async function createStaff(
  context: DemoImportContext,
): Promise<Map<StaffKey, DemoAccount>> {
  const accounts = new Map<StaffKey, DemoAccount>();
  await context.database.transaction(async (connection) => {
    const users = context.users.withConnection(connection);
    for (const member of context.content.staff) {
      const email = `${member.username}@${DEMO_EMAIL_DOMAIN}`;
      const existing = await connection.query
        .selectFrom('user')
        .select(['id', 'email', 'disabledAt'])
        .where('username', '=', member.username)
        .where('deletedAt', 'is', null)
        .executeTakeFirst();
      let userId: string;
      if (existing) {
        if (str(existing.email) !== email)
          throw new DemoImportError(
            'DEMO_USERNAME_TAKEN',
            `The username ${member.username} belongs to an account that is not a demo account.`,
          );
        userId = str(existing.id);
        if (existing.disabledAt) await users.enable(userId);
        await users.update(userId, {
          name: member.name,
          roleScopes: { app: [member.permissionSet] },
        });
        await users.resetPassword(userId, demoPasswordOf(email));
      } else {
        if (await userByEmail(connection, email))
          throw new DemoImportError(
            'DEMO_EMAIL_TAKEN',
            `The address ${email} belongs to another account.`,
          );
        userId = (
          await users.create({
            name: member.name,
            username: member.username,
            email,
            password: demoPasswordOf(email),
            roleScopes: { app: [member.permissionSet] },
          })
        ).id;
      }
      await track(connection, 'user', [userId]);
      accounts.set(member.key, {
        userId,
        username: member.username,
        email,
        name: member.name,
        role:
          member.permissionSet === 'support-supervisor'
            ? 'supervisor'
            : 'agent',
      });
    }
  });
  return accounts;
}

// Catalog and customers.

interface Customers {
  /** Each tag the tickets use, by key: found by name or made. */
  tags: Map<string, string>;
  services: Map<ServiceKey, string>;
  companies: Map<string, Row>;
  contacts: Map<string, Row>;
  /** Each portal contact's account. */
  portalUsers: Map<string, string>;
  customers: DemoAccount[];
}

/**
 * The catalog, the companies and their contacts in one transaction; then each portal contact's account in one of its
 * own. Making an account hashes a password twice (the account's own, then the demo's), which takes a busy server
 * seconds: in the one transaction, 23 accounts held SQLite's only connection past the 60 seconds everything else
 * waits for it, and the mail, notification and Demo Mode jobs running meanwhile failed.
 */
async function createCustomers(
  context: DemoImportContext,
  staff: Map<StaffKey, DemoAccount>,
): Promise<Customers> {
  const { database } = context;
  const created = await database.transaction((connection) =>
    createCatalogAndContacts(connection, context, staff),
  );
  const portalUsers = new Map<string, string>();
  const customers: DemoAccount[] = [];
  for (const portal of created.portals) {
    const customer = await database.transaction((connection) =>
      createPortalAccount(connection, context, portal),
    );
    if (!customer) continue;
    portalUsers.set(portal.key, customer.userId);
    customers.push(customer);
  }
  return {
    tags: created.tags,
    services: created.services,
    companies: created.companies,
    contacts: created.contacts,
    portalUsers,
    customers,
  };
}

/** A contact given a portal account, and what its account is made from. */
interface PortalContact {
  readonly key: string;
  readonly name: string;
  readonly email: string;
  readonly record: Row;
  readonly company: Row;
}

async function createCatalogAndContacts(
  connection: DatabaseConnection,
  context: DemoImportContext,
  staff: Map<StaffKey, DemoAccount>,
): Promise<
  Pick<Customers, 'tags' | 'services' | 'companies' | 'contacts'> & {
    portals: PortalContact[];
  }
> {
  const { content, now } = context;
  const today = localDate(now);
  const owner = (key: StaffKey) => staff.get(key)!.userId;
  // Customers of a year and more: their records predate every ticket.
  const since = new Date(now.getTime() - 400 * DAY);

  const services = new Map<ServiceKey, string>();
  const hasDefault = Boolean(
    await connection.query
      .selectFrom('services')
      .select('id')
      .where('isDefault', '=', true)
      .executeTakeFirst(),
  );
  for (const [index, service] of content.services.entries()) {
    const existing = await connection.query
      .selectFrom('services')
      .select('id')
      .where('name', '=', service.name)
      .executeTakeFirst();
    if (existing) {
      services.set(service.key, str(existing.id));
      continue;
    }
    const id = randomUUID();
    await connection.repository('services').createOne({
      values: {
        id,
        name: service.name,
        description: service.description,
        sort: (index + 1) * 10,
        enabled: true,
        // The installation's first service is its default, as an administrator's first one would be.
        isDefault: !hasDefault && index === 0,
        ...SERVICE_SETTINGS[service.key],
        ...(SERVICE_SETTINGS[service.key].timezone
          ? { timezone: DEMO_TIMEZONE[content.language] }
          : {}),
        createdAt: since,
        updatedAt: since,
      },
    });
    await track(connection, 'services', [id]);
    services.set(service.key, id);
  }

  const tags = new Map<string, string>();
  for (const [index, tag] of content.tags.entries()) {
    const existing = await connection.query
      .selectFrom('tags')
      .select('id')
      .where('name', '=', tag.name)
      .executeTakeFirst();
    if (existing) {
      tags.set(tag.key, str(existing.id));
      continue;
    }
    const id = randomUUID();
    await connection.repository('tags').createOne({
      values: {
        id,
        name: tag.name,
        color: tag.color,
        description: tag.description,
        sort: (index + 1) * 10,
        enabled: true,
        createdAt: since,
        updatedAt: since,
      },
    });
    await track(connection, 'tags', [id]);
    tags.set(tag.key, id);
  }

  const companies = new Map<string, Row>();
  for (const company of content.companies) {
    // The country is the subdivision code's prefix (`CN-32`, `US-OH`), and the revenue is in its currency.
    const country = company.state.slice(0, company.state.indexOf('-'));
    const { record } = await connection.repository('companies').createOne({
      values: {
        id: randomUUID(),
        name: company.name,
        shortName: company.shortName,
        type: company.type,
        industry: company.industry,
        country,
        state: company.state,
        city: company.city,
        address: company.address,
        website: company.website,
        linkedin: company.linkedin,
        employees: company.employees,
        annualRevenue: company.annualRevenue,
        currency:
          company.annualRevenue === null
            ? null
            : (REVENUE_CURRENCIES[country] ?? 'USD'),
        description: company.description,
        ownerId: owner(company.owner),
        status: 'active',
        shareTickets: company.shareTickets,
        createdById: owner(company.owner),
        createdAt: since,
        updatedAt: since,
      },
    });
    await track(connection, 'companies', [str(record.id)]);
    companies.set(company.key, record);
    // Removed with the company, as a logo uploaded to it is (`clear.ts`).
    const logo = DEMO_LOGOS[company.key];
    if (logo)
      await storeCompanyLogo(
        connection,
        { id: str(record.id), shortName: company.shortName },
        Buffer.from(logo, 'base64'),
        owner(company.owner),
        since,
      );
  }

  const contacts = new Map<string, Row>();
  const portals: PortalContact[] = [];
  for (const contact of content.contacts) {
    const company = companies.get(contact.company)!;
    const email = contact.email?.trim().toLowerCase() ?? null;
    const { record } = await connection.repository('contacts').createOne({
      values: {
        id: randomUUID(),
        name: contact.name,
        companyId: str(company.id),
        ...contactPhoneFields(
          contact.phone ? normalizePhone(contact.phone) : null,
        ),
        email,
        jobTitle: contact.jobTitle,
        gender: contact.gender,
        employed: contact.employed,
        primary: contact.primary,
        ownerId: str(company.ownerId),
        portalAccess: false,
        createdById: str(company.ownerId),
        createdAt: since,
        updatedAt: since,
      },
    });
    await track(connection, 'contacts', [str(record.id)]);
    contacts.set(contact.key, record);
    if (!contact.portal || !email || !isDemoEmail(email)) continue;
    portals.push({
      key: contact.key,
      name: contact.name,
      email,
      record,
      company,
    });
  }

  for (const term of content.terms) {
    const company = companies.get(term.company)!;
    const id = randomUUID();
    await connection.repository('companyServices').createOne({
      values: {
        id,
        companyId: str(company.id),
        serviceId: services.get(term.service)!,
        startDate: addDays(today, term.startDays),
        endDate: addDays(today, term.endDays),
        createdById: str(company.ownerId),
        createdAt: since,
        updatedAt: since,
      },
    });
    await track(connection, 'companyServices', [id]);
  }
  return { tags, services, companies, contacts, portals };
}

/**
 * A portal contact's account: the one an earlier import made is linked again; any other account at that address stops
 * the import. Nothing when the account could not be given portal access.
 */
async function createPortalAccount(
  connection: DatabaseConnection,
  context: DemoImportContext,
  { name, email, record, company }: PortalContact,
): Promise<DemoAccount | null> {
  const accounts = context.accounts.withConnection(connection);
  const existing = await userByEmail(connection, email);
  const linked = existing
    ? await connection.query
        .selectFrom('contacts')
        .select('id')
        .where('userId', '=', str(existing.id))
        .executeTakeFirst()
    : undefined;
  if (existing && (linked || existing.username))
    throw new DemoImportError(
      'DEMO_EMAIL_TAKEN',
      `The address ${email} belongs to another account.`,
    );
  const portal = await syncPortalAccount(
    accounts,
    {
      contact: {
        ...record,
        portalAccess: true,
        userId: existing ? str(existing.id) : null,
      },
      previous: existing ? { ...record, portalAccess: false } : null,
      company,
      requested: true,
    },
    (userId) => context.withoutRoles(connection, userId),
  );
  if (!portal.userId) return null;
  await markCustomerAccount(connection, portal.userId);
  await accounts.resetPassword(portal.userId, demoPasswordOf(email));
  await connection.query
    .updateTable('contacts')
    .set({ portalAccess: portal.portalAccess, userId: portal.userId })
    .where('id', '=', str(record.id))
    .execute();
  await track(connection, 'user', [portal.userId]);
  return {
    userId: portal.userId,
    username: null,
    email,
    name,
    role: 'customer',
  };
}

// Tickets.

/** How many tickets beyond those waiting for them each customer has yet to read. */
const UNREAD_LATEST = 2;

/**
 * A customer of the story has been following their tickets, so a new reply stands out in the portal: only what waits for
 * them and their latest replies are unread, and the rest of what they can see is marked read. Removal takes the marks with
 * their tickets.
 */
async function leaveFewUnread(
  connection: DatabaseConnection,
  context: DemoImportContext,
  contacts: Map<string, Row>,
  portalUsers: Map<string, string>,
  ticketIds: readonly string[],
): Promise<void> {
  if (ticketIds.length === 0) return;
  const [rows, replies, substatuses] = await Promise.all([
    connection.query
      .selectFrom('tickets')
      .select(['id', 'companyId', 'status', 'substatusId'])
      .where('id', 'in', [...ticketIds])
      .execute(),
    connection.query
      .selectFrom('ticketEntries')
      .select((eb) => ['ticketId', eb.fn.max('at').as('at')])
      .where('ticketId', 'in', [...ticketIds])
      .where('type', '=', 'reply')
      .groupBy('ticketId')
      .execute(),
    connection.query
      .selectFrom('ticketSubstatuses')
      .select(['id', 'key'])
      .execute(),
  ]);
  const keys = new Map(substatuses.map((row) => [str(row.id), str(row.key)]));
  const repliedAt = new Map(
    replies.map((row) => [
      str(row.ticketId),
      aggregateInstant(connection, row.at)?.getTime() ?? Number.NaN,
    ]),
  );
  for (const [contactKey, userId] of portalUsers) {
    const companyId = str(contacts.get(contactKey)?.companyId);
    const replied = rows
      .filter(
        (row) => str(row.companyId) === companyId && repliedAt.has(str(row.id)),
      )
      .sort(
        (a, b) =>
          (repliedAt.get(str(b.id)) ?? 0) - (repliedAt.get(str(a.id)) ?? 0),
      );
    const others = replied.filter(
      (row) =>
        customerStatus(row.status, keys.get(str(row.substatusId))) !==
        'waitingForYou',
    );
    const read = others.slice(UNREAD_LATEST);
    if (read.length > 0)
      await connection.query
        .insertInto('portalTicketReads')
        .values(
          read.map((row) => ({
            ticketId: str(row.id),
            userId,
            readAt: context.now,
          })),
        )
        .execute();
  }
}

interface TicketRefs {
  staff: Map<StaffKey, DemoAccount>;
  tags: Map<string, string>;
  services: Map<ServiceKey, string>;
  companies: Map<string, Row>;
  contacts: Map<string, Row>;
  portalUsers: Map<string, string>;
  /** The demo mailbox, and each email ticket's mail so far. */
  mailbox: Row;
  threads: Map<string, DemoThread>;
  /** The demo's chat groups, and the account a group's tickets are created and taken in by. */
  groups: Map<string, DemoGroup>;
  chatActor: Record<DemoGroup['provider'], string>;
  /** The demo's API accesses by key: an `api` ticket is created by its access's service account. */
  apiClients: Map<string, DemoApiAccess>;
}

interface DemoApiAccess {
  readonly id: string;
  readonly serviceUserId: string;
}

/**
 * The customers' systems the dataset gives API access: for each a service account, the access and its key, as
 * Settings → API access makes them, and a webhook to a made-up receiver that nothing is sent to
 * (`isDemoWebhookTarget`). The key's secret is not kept: regenerating it gives one to try the API with. Removal takes
 * them with their companies, as it takes any access someone gave a demo company.
 */
async function createDemoApiClients(
  context: DemoImportContext,
  companies: Map<string, Row>,
  staff: Map<StaffKey, DemoAccount>,
): Promise<Map<string, DemoApiAccess>> {
  const result = new Map<string, DemoApiAccess>();
  const actorId = staff.get('supervisor')!.userId;
  for (const client of context.content.apiClients) {
    const company = companies.get(client.company);
    if (!company) continue;
    // Outside any transaction, as a channel's account is made.
    const account = await context.accounts.createServiceAccount({
      name: client.name,
    });
    const id = randomUUID();
    const sealed = context.sealWebhookSecret?.(id) ?? null;
    // Given a week before the oldest thing it did would be forgotten: long enough ago to have a history.
    const at = hoursAgo(context, 24 * 60);
    await context.database.transaction(async (connection) => {
      await connection.query
        .insertInto('supportApiClients')
        .values({
          id,
          name: client.name,
          companyId: str(company.id),
          serviceUserId: account.id,
          keyId: null,
          revokedAt: null,
          createdById: actorId,
          createdAt: at,
          updatedAt: at,
          webhookUrl: sealed ? client.webhookUrl : null,
          webhookSecret: sealed,
          webhookEvents: sealed ? JSON.stringify([...WEBHOOK_EVENTS]) : null,
          webhookEnabled: Boolean(sealed),
        })
        .execute();
    });
    const keyId = await context.apiKey?.({
      serviceUserId: account.id,
      name: client.name,
      actorId,
    });
    if (keyId)
      await context.database
        .connection()
        .query.updateTable('supportApiClients')
        .set({ keyId })
        .where('id', '=', id)
        .execute();
    result.set(client.key, { id, serviceUserId: account.id });
  }
  return result;
}

/**
 * What the story says of an access beyond what its tickets left behind: a request the API refused, and a last notice
 * that failed for good. The notices of its tickets were queued as the tickets were written, and count as delivered.
 */
async function writeDemoApiHistory(
  connection: DatabaseConnection,
  context: DemoImportContext,
  apiClients: Map<string, DemoApiAccess>,
): Promise<void> {
  for (const client of context.content.apiClients) {
    const access = apiClients.get(client.key);
    if (!access) continue;
    if (client.refusal)
      await connection.query
        .insertInto('supportApiRefusals')
        .values({
          id: randomUUID(),
          clientId: access.id,
          at: hoursAgo(context, client.refusal.hoursAgo),
          operation: client.refusal.operation,
          status: client.refusal.status,
          reason: client.refusal.reason,
          field: client.refusal.field ?? null,
        })
        .execute();
    if (!client.lastDeliveryFailed) continue;
    // Its latest notice, queued as its ticket was written: the receiver answered 503 every time it was tried, so it
    // stays failed until someone sends it again from the delivery log, which then counts as delivered.
    const latest = await connection.query
      .selectFrom('supportWebhookDeliveries')
      .select('id')
      .where('clientId', '=', access.id)
      .orderBy('createdAt', 'desc')
      .orderBy('id', 'desc')
      .executeTakeFirst();
    if (latest)
      await connection.query
        .updateTable('supportWebhookDeliveries')
        .set({
          state: 'failed',
          attempts: 8,
          nextAttemptAt: null,
          claimedUntil: null,
          lastStatusCode: 503,
          lastError: 'BAD_STATUS',
          deliveredAt: null,
        })
        .where('id', '=', str(latest.id))
        .execute();
  }
}

async function substatusId(
  connection: DatabaseConnection,
  status: string,
  key: string,
): Promise<string | null> {
  const row = await connection.query
    .selectFrom('ticketSubstatuses')
    .select('id')
    .where('status', '=', status)
    .where('key', '=', key)
    .where('enabled', '=', true)
    .executeTakeFirst();
  return row ? str(row.id) : null;
}

async function ticketRow(
  connection: DatabaseConnection,
  id: string,
): Promise<Row> {
  const row = await connection
    .repository('tickets')
    .findOne({ filter: { id } });
  if (!row) throw new Error(`Demo ticket ${id} is missing.`);
  return row;
}

/** The ticket sources that are a chat channel: a ticket from one came from a contact's message in its `group`. */
const CHAT_SOURCES: ReadonlySet<string> = new Set([
  'feishu',
  'slack',
  'discord',
  'teams',
  'wechat',
  'whatsapp',
]);
const isChatSource = (
  source: DemoTicket['source'],
): source is 'feishu' | 'slack' | 'discord' | 'teams' | 'wechat' | 'whatsapp' =>
  CHAT_SOURCES.has(source);

async function createDemoTicket(
  connection: DatabaseConnection,
  context: DemoImportContext,
  ticket: DemoTicket,
  refs: TicketRefs,
): Promise<string> {
  const created = hoursAgo(context, ticket.createdHoursAgo);
  context.setClock(created);
  const company = refs.companies.get(ticket.company)!;
  const contact = refs.contacts.get(ticket.contact)!;
  const portalUser =
    ticket.source === 'portal'
      ? refs.portalUsers.get(ticket.contact)
      : undefined;
  const userOf = (key: StaffKey) => refs.staff.get(key)!.userId;
  const tags = refs.tags;
  const group = ticket.group ? refs.groups.get(ticket.group) : undefined;
  const inChat = CHAT_SOURCES.has(ticket.source) && Boolean(group);
  // A ticket a customer's system created is that access's: its service account creates it and stores its files.
  const api =
    ticket.source === 'api' && ticket.apiClient
      ? refs.apiClients.get(ticket.apiClient)
      : undefined;
  const chatActor = group
    ? refs.chatActor[group.provider]
    : (api?.serviceUserId ?? userOf(ticket.createdBy));
  const { id } = await createTicket(
    connection,
    context.runtime,
    {
      title: ticket.title,
      description: ticket.description,
      companyId: str(company.id),
      contactId: str(contact.id),
      priority: ticket.priority,
      tagIds: ticket.tags.map((key) => tags.get(key)!).filter(Boolean),
      ownerId: ticket.owner ? userOf(ticket.owner) : null,
      source:
        ticket.source === 'email' ||
        ticket.source === 'form' ||
        isChatSource(ticket.source)
          ? ticket.source
          : api
            ? 'api'
            : portalUser
              ? 'portal'
              : 'manual',
      ...(api ? { externalId: ticket.externalId ?? null } : {}),
    },
    portalUser ?? (inChat || api ? chatActor : userOf(ticket.createdBy)),
    {
      now: created,
      // The demo's tickets are given to the demo's people only: the installation's assignment rules stay out of it.
      autoAssign: false,
      agents: false,
      // Nor are they posted to the team's chat channels: they are not news.
      channelNotifications: false,
      // A ticket from a group was opened by its customer's topic, as the channel records it.
      ...(inChat
        ? {
            createdBy: {
              type: 'customer' as const,
              id: str(contact.userId) || null,
            },
          }
        : {}),
      // A ticket from mail was made as the support mailbox makes one: created by its customer when it went in on its
      // own, by the colleague who made it a ticket by hand otherwise.
      // One from the web form likewise: by its customer from the known address, or by who made it one.
      ...(ticket.source === 'email' || ticket.source === 'form'
        ? {
            createdBy: ticket.claimedBy
              ? { type: 'person' as const, id: userOf(ticket.claimedBy) }
              : {
                  type: 'customer' as const,
                  id: str(contact.userId) || null,
                },
          }
        : {}),
    },
  );
  await track(connection, 'tickets', [id]);
  if (ticket.service) {
    const row = await ticketRow(connection, id);
    const service = await connection
      .repository('services')
      .findOne({ filter: { id: refs.services.get(ticket.service)! } });
    if (!service) throw new Error(`Demo service ${ticket.service} is missing.`);
    const policy = slaPolicyFor(service, ticket.priority);
    if (
      !(await updateTicketIf(connection, id, Number(row.lifecycleVersion), {
        serviceId: str(service.id),
        slaPolicy: policy,
        ...slaSchedule(policy, slaRecordOf(row)),
        updatedAt: created,
      }))
    )
      throw new Error('A demo ticket changed while its service was set.');
  }
  // An email ticket came from its contact's mail, which is its first message, as the mailbox's processing writes it.
  const byMail = ticket.source === 'email';
  let thread: DemoThread | undefined;
  let firstEntryId: string | undefined;
  if (byMail) {
    const first = await appendEntry(connection, {
      ticketId: id,
      // Just after the ticket is created, as processing writes it, so the timeline reads in that order.
      at: new Date(created.getTime() + 1000),
      type: 'customerMessage',
      actorType: 'customer',
      actorId: refs.portalUsers.get(ticket.contact) ?? null,
      content: ticket.description,
      // Its runs are the story's, recorded: the import asks the agents nothing.
      askAgents: false,
      customerVisible: true,
    });
    firstEntryId = str(first.id);
    thread = await openedByMail(connection, {
      mailbox: refs.mailbox,
      ticket,
      ticketId: id,
      number: Number((await ticketRow(connection, id)).number),
      contact,
      entryId: str(first.id),
      at: created,
      claimedById: ticket.claimedBy ? userOf(ticket.claimedBy) : null,
      language: context.content.language,
    });
    refs.threads.set(ticket.key, thread);
  } else if (ticket.source === 'form') {
    // Its words are its description; the thread its replies go by starts from the form's acknowledgement.
    thread = await openedByForm(connection, {
      mailbox: refs.mailbox,
      ticket,
      ticketId: id,
      number: Number((await ticketRow(connection, id)).number),
      contact,
      at: created,
      decidedById: ticket.claimedBy ? userOf(ticket.claimedBy) : null,
      language: context.content.language,
    });
    refs.threads.set(ticket.key, thread);
  }
  if (ticket.translation) {
    const at = new Date(created.getTime() + 3000);
    const result = {
      language: ticket.language ?? 'en-US',
      requested: null,
      ...ticket.translation,
    };
    await writeTranslation(
      connection,
      { id: null },
      {
        ticketId: id,
        sourceKey: OPENING,
        title: ticket.title,
        text: ticket.description,
      },
      context.content.language,
      result,
      at,
    );
    // The title as a piece of its own too, which is where the ticket's heading reads its translation from.
    if (ticket.translation.title)
      await writeTranslation(
        connection,
        { id: null },
        { ticketId: id, sourceKey: TITLE, title: null, text: ticket.title },
        context.content.language,
        { ...result, title: null, text: ticket.translation.title },
        at,
      );
  }
  // Into the other languages a colleague may read in: the title and the opening each as a piece of its own, as a
  // translation asked for under each is kept, and the first message of a mail or a chat as the opening.
  for (const [language, pieces] of Object.entries(
    ticket.translatedInto ?? {},
  )) {
    const at = new Date(created.getTime() + 3000);
    await writeTranslation(
      connection,
      { id: null },
      { ticketId: id, sourceKey: TITLE, title: null, text: ticket.title },
      language,
      translated(pieces.title, ticket.language),
      at,
    );
    await writeTranslation(
      connection,
      { id: null },
      {
        ticketId: id,
        sourceKey: OPENING,
        title: null,
        text: ticket.description,
      },
      language,
      translated(pieces.opening, ticket.language),
      at,
    );
    if (firstEntryId)
      await writeTranslation(
        connection,
        { id: null },
        {
          ticketId: id,
          sourceKey: firstEntryId,
          title: null,
          text: ticket.description,
        },
        language,
        translated(pieces.opening, ticket.language),
        at,
      );
  }
  if (firstEntryId && ticket.translation)
    await writeTranslation(
      connection,
      { id: null },
      {
        ticketId: id,
        sourceKey: firstEntryId,
        title: null,
        text: ticket.description,
      },
      context.content.language,
      {
        language: ticket.language ?? 'en-US',
        requested: null,
        title: null,
        text: ticket.translation.text,
      },
      created,
    );
  // A ticket from a group came from its contact's topic there, which is its description, as the channel writes it.
  let chat: DemoChatThread | undefined;
  if (inChat)
    chat = await openedInChat(connection, {
      group: group!,
      ticketId: id,
      number: Number((await ticketRow(connection, id)).number),
      contactKey: ticket.contact,
      contactName: str(contact.name),
      text: ticket.description,
      at: created,
      language: ticket.language ?? context.content.language,
    });
  let owner = ticket.owner;
  let participants: string[] = [];
  for (const step of ticket.steps) {
    const at = after(context, created, step.at);
    context.setClock(at);
    const by = step.by ?? owner ?? ticket.createdBy;
    const viaMail = Boolean(thread && step.kind === 'customer' && step.viaMail);
    // In a group, whoever writes is named by the channel: another member than the ticket's contact signs their words,
    // and a colleague answering in the group itself is taken in by the channel's account.
    const writer =
      chat && step.kind === 'customer' && step.from
        ? refs.contacts.get(step.from)
        : undefined;
    const inChannel = Boolean(
      chat && step.kind === 'reply' && step.chat === 'inChannel',
    );
    const entryId = await runStep(
      connection,
      context,
      id,
      writer && step.kind === 'customer'
        ? { ...step, text: `${str(writer.name)}：${step.text}` }
        : step,
      {
        at,
        actorId: inChannel ? chatActor : userOf(by),
        portalUser,
        contactUser: refs.portalUsers.get(
          step.kind === 'customer' && step.from ? step.from : ticket.contact,
        ),
        // What a customer's system writes for them is theirs too, as what came by mail or in a group is.
        viaMail: viaMail || Boolean((chat || api) && step.kind === 'customer'),
        // A ticket a customer's system created is answered through the API, as one from a group is in the group: a
        // note on it is no response.
        inChat: Boolean(chat || api),
      },
    );
    if (entryId && step.kind === 'customer' && step.translation)
      await writeTranslation(
        connection,
        { id: null },
        { ticketId: id, sourceKey: entryId, title: null, text: step.text },
        context.content.language,
        {
          language: ticket.language ?? 'en-US',
          requested: null,
          title: null,
          text: writer
            ? `${str(writer.name)}：${step.translation}`
            : step.translation,
        },
        at,
      );
    if (entryId && step.kind === 'customer')
      for (const [language, piece] of Object.entries(step.translatedInto ?? {}))
        await writeTranslation(
          connection,
          { id: null },
          { ticketId: id, sourceKey: entryId, title: null, text: step.text },
          language,
          translated(piece, ticket.language),
          at,
        );
    const attachments =
      entryId && step.kind === 'customer' && step.attachments?.length
        ? await storeDemoAttachments(connection, {
            entryId,
            actorId: chatActor,
            company: ticket.company,
            files: step.attachments,
            at,
          })
        : undefined;
    if (chat && entryId && step.kind === 'customer')
      await saidInChat(connection, chat, {
        ticketId: id,
        entryId,
        files: attachments?.files,
        senderKey: step.from ?? ticket.contact,
        senderName: str((writer ?? contact).name),
        text: step.text,
        at,
      });
    if (chat && entryId && step.kind === 'reply')
      await (inChannel
        ? repliedInChat(connection, chat, {
            ticketId: id,
            entryId,
            name: refs.staff.get(by)!.name,
            text: step.text,
            at,
          })
        : repliedToChat(connection, chat, {
            ticketId: id,
            entryId,
            text: step.text,
            at,
            failed: step.chat === 'failed',
          }));
    if (thread && entryId && step.kind === 'customer' && viaMail) {
      const row = await ticketRow(connection, id);
      await addedByMail(connection, {
        mailbox: refs.mailbox,
        thread,
        ticketId: id,
        number: Number(row.number),
        title: str(row.title),
        contact,
        entryId,
        text: step.text,
        at,
      });
    }
    // A reply on an email ticket went out by mail.
    if (thread && entryId && step.kind === 'reply')
      await recordSent(connection, {
        mailbox: refs.mailbox,
        ticketId: id,
        entryId,
        key: `entry:${entryId}`,
        text: step.text,
        at,
        to: contact,
      });
    if (step.kind === 'assign') {
      owner = step.to;
      const row = await ticketRow(connection, id);
      const to = userOf(step.to);
      if (
        !(await updateTicketIf(connection, id, Number(row.lifecycleVersion), {
          ownerId: to,
          updatedAt: at,
        }))
      )
        throw new Error('A demo ticket changed while it was assigned.');
      await appendEntry(connection, {
        ticketId: id,
        at,
        type: 'activity',
        actorType: 'person',
        actorId: userOf(by),
        action: 'assigned',
        changes: [{ field: 'ownerId', from: row.ownerId ?? null, to }],
      });
    }
    // Written as the ticket update route writes it.
    if (step.kind === 'participants') {
      const added = step.add.map(userOf);
      const next = [...participants, ...added];
      const row = await ticketRow(connection, id);
      if (
        !(await updateTicketIf(connection, id, Number(row.lifecycleVersion), {
          updatedAt: at,
        }))
      )
        throw new Error('A demo ticket changed while people were added.');
      for (const userId of added)
        await connection.query
          .insertInto('ticketParticipants')
          .values({ id: randomUUID(), ticketId: id, userId, createdAt: at })
          .execute();
      await appendEntry(connection, {
        ticketId: id,
        at,
        type: 'activity',
        actorType: 'person',
        actorId: userOf(by),
        action: 'participantsChanged',
        changes: [{ field: 'participantIds', from: participants, to: next }],
      });
      participants = next;
    }
  }
  for (const triage of ticket.triages ?? [])
    await recordTriage(connection, id, triage, {
      at: after(context, created, triage.at),
      tagIds: triage.tags.map((key) => tags.get(key)!).filter(Boolean),
    });
  return id;
}

/**
 * A triage that ran on a demo ticket, as a finished run that set the ticket's tags and priority itself: through the
 * same write a real run's result goes through (`applyTriage`), so the timeline holds the agent's changes with the
 * run behind them and what the ticket already has is left out. On the word of whoever turned the agents on, as a
 * real run is. Written after the story's steps, since a customer message written through the domain would queue a
 * real triage on a demo ticket.
 *
 * It keeps its process as a real run does, so the drawer over the ticket shows how it got there and not only what it
 * concluded: the skill it followed, the ticket it read, and what the customer had written by then, which for a ticket
 * triaged as it came in is nothing beyond the ticket itself.
 */
async function recordTriage(
  connection: DatabaseConnection,
  ticketId: string,
  triage: DemoTriage,
  { at, tagIds }: { readonly at: Date; readonly tagIds: readonly string[] },
): Promise<void> {
  const setting = await readSetting(connection, 'agent');
  const slash = triage.model.indexOf('/');
  const runId = sortableId();
  const result = { tagIds, priority: triage.priority, reason: triage.reason };
  const read = await connection.query
    .selectFrom('ticketEntries')
    .select(['id'])
    .where('ticketId', '=', ticketId)
    .where('type', '=', 'customerMessage')
    .where('at', '<=', at)
    .orderBy('id')
    .execute();
  const trace: AgentTrace = {
    instruction: {
      skill: 'ticket-triage',
      skillVersion: triage.skillVersion,
      settingVersion: setting.version,
      backgroundIncluded: Boolean(setting.values.background),
    },
    steps: [],
  };
  traceRead(trace, 'read_ticket', [{ type: 'ticket', id: ticketId }]);
  traceRead(
    trace,
    'read_timeline',
    read.map((entry) => ({ type: 'entry' as const, id: String(entry.id) })),
  );
  await connection.query
    .insertInto('supportAgentRuns')
    .values({
      id: runId,
      capability: 'triage',
      ticketId,
      status: 'succeeded',
      settingVersion: setting.version,
      authorizedById: setting.updatedById,
      modelService: triage.model.slice(0, slash),
      model: triage.model.slice(slash + 1),
      skillVersion: triage.skillVersion,
      attempts: 1,
      nextAttemptAt: at,
      trigger: 'ticketCreated',
      result: JSON.stringify(result),
      trace: JSON.stringify(trace),
      createdAt: at,
      startedAt: at,
      finishedAt: at,
    })
    .execute();
  const applied = await applyTriage(
    connection,
    { id: runId, ticketId },
    result,
    at,
    // It ran as the ticket came in, open; the story after it may have finished the ticket since.
    { whenDone: true },
  );
  await connection.query
    .updateTable('supportAgentRuns')
    .set({ result: JSON.stringify({ ...result, applied }) })
    .where('id', '=', runId)
    .execute();
}

/**
 * A look into a demo ticket as it came in, as a finished run: what a real run writes when it ends, the internal note
 * as the agent's own entry on the timeline with the run behind it, and the run's result holding the summary, what to
 * avoid, the note and the sources it accounted for, so the ticket's Agent card shows where it stands and what was
 * checked. On the word of whoever turned the agents on, as a real run is. The note's time is the story's, soon after
 * the ticket was created, so it stands before whatever colleagues wrote next.
 *
 * It cites nothing: the story's note names no other record. The count of the company's other tickets is the story's
 * own, those created in the days an investigation reads before it ran, as a real run would have found them.
 */
async function recordInvestigation(
  connection: DatabaseConnection,
  ticketId: string,
  investigation: DemoInvestigation,
  { at, companyId }: { readonly at: Date; readonly companyId: string },
): Promise<void> {
  const setting = await readSetting(connection, 'agent');
  const slash = investigation.model.indexOf('/');
  const runId = sortableId();
  const others = await connection.query
    .selectFrom('tickets')
    .select(['id'])
    .where('companyId', '=', companyId)
    .where('id', '!=', ticketId)
    .where('createdAt', '>=', new Date(at.getTime() - COMPANY_DAYS * 24 * HOUR))
    .where('createdAt', '<=', at)
    .execute();
  const sources = investigation.sources.map((check) =>
    check.source === 'companyTickets'
      ? { ...check, count: others.length }
      : check,
  );
  const trace: AgentTrace = {
    instruction: {
      skill: 'ticket-investigation',
      skillVersion: investigation.skillVersion,
      settingVersion: setting.version,
      backgroundIncluded: Boolean(setting.values.background),
    },
    steps: [],
  };
  traceRead(trace, 'read_ticket', [{ type: 'ticket', id: ticketId }]);
  await connection.query
    .insertInto('supportAgentRuns')
    .values({
      id: runId,
      capability: 'investigation',
      ticketId,
      status: 'succeeded',
      settingVersion: setting.version,
      authorizedById: setting.updatedById,
      modelService: investigation.model.slice(0, slash),
      model: investigation.model.slice(slash + 1),
      skillVersion: investigation.skillVersion,
      attempts: 1,
      nextAttemptAt: at,
      trigger: 'ticketCreated',
      trace: JSON.stringify(trace),
      createdAt: at,
      startedAt: at,
      finishedAt: at,
    })
    .execute();
  const entry = await appendEntry(connection, {
    ticketId,
    at,
    type: 'note',
    actorType: 'agent',
    actorId: null,
    content: investigation.note,
    customerVisible: false,
    agentRunId: runId,
  });
  await connection.query
    .updateTable('supportAgentRuns')
    .set({
      result: JSON.stringify({
        // A run of an earlier skill gave its conclusion apart; a current one heads its note with it.
        ...(investigation.summary ? { summary: investigation.summary } : {}),
        avoid: investigation.avoid,
        note: investigation.note,
        citations: [],
        sources,
        noteEntryId: String(entry.id),
      }),
    })
    .where('id', '=', runId)
    .execute();
}

/**
 * A ticket's summary with its next step, as a finished next-step run, which is what writes a summary: its result holds
 * the summary, and it read the whole timeline as it stands once the story is written, so the card shows it as up to
 * date. On the word of whoever turned the agents on, as a real run is. Its process keeps the skill it followed, the
 * ticket and the timeline it read.
 */
async function recordBrief(
  connection: DatabaseConnection,
  context: DemoImportContext,
  ticketId: string,
  brief: DemoBrief,
): Promise<void> {
  const setting = await readSetting(connection, 'agent');
  const slash = brief.model.indexOf('/');
  const ticket = await connection.query
    .selectFrom('tickets')
    .select('createdAt')
    .where('id', '=', ticketId)
    .executeTakeFirstOrThrow();
  const at = after(context, toDate(ticket.createdAt)!, brief.at);
  const entries = await connection.query
    .selectFrom('ticketEntries')
    .select('id')
    .where('ticketId', '=', ticketId)
    .orderBy('id')
    .execute();
  const readFrom = entries.at(0) ? String(entries[0].id) : null;
  const readUpTo = entries.at(-1) ? String(entries.at(-1)!.id) : null;
  const trace: AgentTrace = {
    instruction: {
      skill: 'ticket-brief',
      skillVersion: brief.skillVersion,
      settingVersion: setting.version,
      backgroundIncluded: Boolean(setting.values.background),
      readFrom,
      readUpTo,
      entryCount: entries.length,
    },
    steps: [],
  };
  traceRead(trace, 'read_ticket', [{ type: 'ticket', id: ticketId }]);
  traceRead(
    trace,
    'read_timeline',
    entries.map((entry) => ({ type: 'entry' as const, id: String(entry.id) })),
  );
  await connection.query
    .insertInto('supportAgentRuns')
    .values({
      id: sortableId(),
      capability: 'nextStep',
      ticketId,
      status: 'succeeded',
      settingVersion: setting.version,
      authorizedById: setting.updatedById,
      modelService: brief.model.slice(0, slash),
      model: brief.model.slice(slash + 1),
      skillVersion: brief.skillVersion,
      attempts: 1,
      nextAttemptAt: at,
      trigger: 'person',
      result: JSON.stringify({ summary: brief.summary }),
      trace: JSON.stringify(trace),
      sourceEntryId: readUpTo,
      createdAt: at,
      startedAt: at,
      finishedAt: at,
    })
    .execute();
}

/** The story's tickets and tasks by key, as this installation numbered them, for a recorded run to name them. */
interface DemoRefs {
  readonly tickets: ReadonlyMap<
    string,
    { readonly id: string; readonly number: number; readonly title: string }
  >;
  readonly tasks: ReadonlyMap<
    string,
    { readonly id: string; readonly number: number; readonly title: string }
  >;
}

/**
 * A recorded translation as the run's result is kept: the model it ran on is the story's to say. The language it found
 * is written as the story tags the ticket (a run may answer `en` for `en-US`), so the customer's language read from the
 * translations stays the one the story gives.
 */
function translated(piece: DemoTranslatedPiece, language?: string) {
  return {
    language: language ?? piece.language,
    requested: piece.requested,
    title: piece.title,
    text: piece.text,
  };
}

/**
 * What the customer agent prepared on trial after the customer's latest message, as a finished reply run of its own:
 * the run's result, a draft waiting in the reply box or a handover, and what the help center should have answered as a
 * knowledge gap, all through the write a real run's result goes through (`writeCustomerReplyOutcome`). The articles it
 * cites are this installation's, linked from the help center as a real run links them. On the word of whoever turned
 * the agents on, as a real run is.
 */
async function recordCustomerReply(
  connection: DatabaseConnection,
  context: DemoImportContext,
  ticketId: string,
  reply: DemoCustomerReply,
  articles: ReadonlyMap<string, Omit<DraftSource, 'excerpt'>>,
  supervisorId: string,
): Promise<void> {
  const setting = await readSetting(connection, 'agent');
  const ticket = await connection.query
    .selectFrom('tickets')
    .select(['createdAt', 'customerLanguage'])
    .where('id', '=', ticketId)
    .executeTakeFirstOrThrow();
  const at = after(context, toDate(ticket.createdAt)!, reply.at);
  // What it read: the conversation with the customer as it stood, and it answers their latest message.
  const exchange = await connection.query
    .selectFrom('ticketEntries')
    .select(['id', 'type'])
    .where('ticketId', '=', ticketId)
    .where('type', 'in', ['customerMessage', 'reply'])
    .where('at', '<=', at)
    .orderBy('id')
    .execute();
  const messages = exchange.filter((entry) => entry.type === 'customerMessage');
  const citations = reply.citations.flatMap((key) => {
    const article = articles.get(key);
    return article ? [article] : [];
  });
  const outcome = {
    text: withHelpLinks(
      reply.text,
      citations,
      context.helpAddress ?? null,
      str(ticket.customerLanguage) || null,
    ),
    answerable: reply.answerable,
    gap: reply.gap,
    citations,
    handoff: reply.handoff,
    ...(reply.courtesy !== undefined ? { courtesy: reply.courtesy } : {}),
    ...(reply.asks !== undefined ? { asks: reply.asks } : {}),
  };
  const trace: AgentTrace = {
    instruction: {
      skill: 'auto-reply',
      skillVersion: reply.skillVersion,
      settingVersion: setting.version,
      backgroundIncluded: Boolean(setting.values.background),
      helpCenterOpen: true,
    },
    steps: [],
  };
  traceRead(trace, 'read_ticket', [{ type: 'ticket', id: ticketId }]);
  traceRead(
    trace,
    'read_timeline',
    exchange.map((entry) => ({ type: 'entry' as const, id: str(entry.id) })),
  );
  const slash = reply.model.indexOf('/');
  const runId = sortableId();
  await connection.query
    .insertInto('supportAgentRuns')
    .values({
      id: runId,
      capability: 'reply',
      ticketId,
      status: 'succeeded',
      settingVersion: setting.version,
      authorizedById: setting.updatedById,
      modelService: reply.model.slice(0, slash),
      model: reply.model.slice(slash + 1),
      skillVersion: reply.skillVersion,
      attempts: 1,
      nextAttemptAt: at,
      // The ticket coming in asks for one as its first message does; a message after it asks again.
      trigger: messages.length > 1 ? 'customerMessage' : 'ticketCreated',
      sourceEntryId: messages.length ? str(messages.at(-1)!.id) : null,
      result: JSON.stringify({
        ...outcome,
        mode: 'suggest',
        ...(reply.held ? { held: reply.held } : {}),
      }),
      trace: JSON.stringify(trace),
      createdAt: at,
      startedAt: at,
      finishedAt: at,
    })
    .execute();
  // A gap filled long ago was noted then; its owner, who took the ticket up after, is not told of the handover now.
  if (reply.resolved) {
    if (outcome.gap)
      await noteGap(connection, { id: runId, ticketId }, outcome.gap, at);
  } else
    await writeCustomerReplyOutcome(
      connection,
      { id: runId, ticketId },
      outcome,
      at,
    );
  const gap = () =>
    connection.query
      .updateTable('supportKnowledgeGaps')
      .where('ticketId', '=', ticketId)
      .where('runId', '=', runId);
  if (reply.advice) {
    const advice = reply.advice;
    const adviceAt = after(context, toDate(ticket.createdAt)!, advice.at);
    const article = advice.target ? articles.get(advice.target) : undefined;
    const result: GapAdvice = {
      placement: advice.placement,
      target: article
        ? { docId: article.docId, title: article.title, scope: article.scope }
        : null,
      section: advice.section,
      title: advice.title,
      visibility: advice.visibility,
      reason: advice.reason,
      outline: advice.outline,
      content: advice.content,
      unknowns: advice.unknowns,
    };
    const adviceSlash = advice.model.indexOf('/');
    const adviceRunId = sortableId();
    // Asked for by the supervisor, who keeps the knowledge base, as the page's Generate asks: a run on their word.
    await connection.query
      .insertInto('supportAgentRuns')
      .values({
        id: adviceRunId,
        capability: 'gapAdvice',
        ticketId,
        status: 'succeeded',
        settingVersion: setting.version,
        authorizedById: supervisorId,
        modelService: advice.model.slice(0, adviceSlash),
        model: advice.model.slice(adviceSlash + 1),
        skillVersion: advice.skillVersion,
        attempts: 1,
        nextAttemptAt: adviceAt,
        trigger: 'person',
        result: JSON.stringify(result),
        trace: JSON.stringify({
          instruction: {
            skill: 'knowledge-gap-advice',
            skillVersion: advice.skillVersion,
            settingVersion: setting.version,
            backgroundIncluded: false,
          },
          steps: [],
        } satisfies AgentTrace),
        createdAt: adviceAt,
        startedAt: adviceAt,
        finishedAt: adviceAt,
      })
      .execute();
    await gap()
      .set({
        advice: JSON.stringify(result),
        adviceRunId,
        advisedAt: adviceAt,
      })
      .execute();
  }
  if (reply.resolved)
    await gap()
      .set({
        status: 'resolved',
        resolvedById: supervisorId,
        resolvedAt: after(
          context,
          toDate(ticket.createdAt)!,
          reply.resolved.at,
        ),
      })
      .execute();
}

async function demoRefs(
  connection: DatabaseConnection,
  tickets: ReadonlyMap<string, string>,
  tasks: ReadonlyMap<string, string>,
): Promise<DemoRefs> {
  const read = async (
    table: 'tickets' | 'tasks',
    ids: ReadonlyMap<string, string>,
  ) => {
    const rows = ids.size
      ? await connection.query
          .selectFrom(table)
          .select(['id', 'number', 'title'])
          .where('id', 'in', [...ids.values()])
          .execute()
      : [];
    const byId = new Map(rows.map((row) => [str(row.id), row]));
    return new Map(
      [...ids].flatMap(([key, id]) => {
        const row = byId.get(id);
        return row
          ? [[key, { id, number: Number(row.number), title: str(row.title) }]]
          : [];
      }),
    );
  };
  return {
    tickets: await read('tickets', tickets),
    tasks: await read('tasks', tasks),
  };
}

/**
 * A recorded run's text with the story's records named as this installation numbered them: `{{ticket:<key>}}` and
 * `{{task:<key>}}` become `#<number> <title>` and `T-<number> <title>` linked to their pages, as an investigation's
 * note links what it cites, or, where `base` is null, the bare `#<number>` and `T-<number>` a summary writes. A record
 * the story does not have leaves nothing.
 */
export function fillRefs(
  text: string,
  refs: DemoRefs,
  base: string | null,
): string {
  const root = (base ?? '').replace(/\/+$/u, '');
  return text.replace(
    /\{\{(ticket|task):(\w+)\}\}/gu,
    (_, kind: string, key: string) => {
      const ticket = kind === 'ticket';
      const record = (ticket ? refs.tickets : refs.tasks).get(key);
      if (!record) return '';
      const label = ticket ? `#${record.number}` : `T-${record.number}`;
      if (base === null) return label;
      const page = ticket
        ? `${root}/tickets/everything/${record.id}`
        : `${root}/tasks/mine/${record.id}`;
      return `[${label} ${record.title}](${page})`;
    },
  );
}

/**
 * A look for the same problem that ran on a demo ticket as it came in and found no ticket it was sure of, as a finished
 * run: what a real run writes then, its result naming no ticket found, so the ticket's Agent card says nothing was
 * found. The tickets it was not sure of are in its result, with their numbers, and stand as pending `maybeSame`
 * suggestions written through the same write a real run's doubts go through (`writeMaybeSame`), for a person to
 * answer on the card. On the word of whoever turned the agents on, as a real run is. Its process keeps the skill it
 * followed and the tickets it was compared with, those the recorded run read.
 */
async function recordNoSimilar(
  connection: DatabaseConnection,
  ticketId: string,
  look: DemoNoSimilar,
  {
    at,
    compared,
    unsure,
  }: {
    readonly at: Date;
    readonly compared: readonly string[];
    readonly unsure: readonly string[];
  },
): Promise<void> {
  const setting = await readSetting(connection, 'agent');
  const slash = look.model.indexOf('/');
  const trace: AgentTrace = {
    instruction: {
      skill: 'ticket-grouping',
      skillVersion: look.skillVersion,
      settingVersion: setting.version,
      backgroundIncluded: false,
      inputs: { ticketIds: [...compared] },
    },
    steps: [],
  };
  traceRead(trace, 'read_ticket', [{ type: 'ticket', id: ticketId }]);
  traceRead(
    trace,
    'read_recent_tickets',
    compared.map((id) => ({ type: 'ticket' as const, id })),
  );
  const doubted = look.unsure && unsure.length ? look.unsure : null;
  const numbers: number[] = [];
  for (const id of unsure)
    numbers.push(Number((await ticketRow(connection, id)).number));
  const runId = sortableId();
  await connection.query
    .insertInto('supportAgentRuns')
    .values({
      id: runId,
      capability: 'grouping',
      ticketId,
      status: 'succeeded',
      settingVersion: setting.version,
      authorizedById: setting.updatedById,
      modelService: look.model.slice(0, slash),
      model: look.model.slice(slash + 1),
      skillVersion: look.skillVersion,
      attempts: 1,
      nextAttemptAt: at,
      trigger: 'ticketCreated',
      result: JSON.stringify({
        theme: null,
        tickets: 0,
        added: 0,
        found: [],
        ...(doubted
          ? {
              unsure: {
                tickets: numbers,
                reason: doubted.reason,
                theme: doubted.theme,
              },
            }
          : {}),
      }),
      trace: JSON.stringify(trace),
      createdAt: at,
      startedAt: at,
      finishedAt: at,
    })
    .execute();
  if (doubted)
    await writeMaybeSame(
      connection,
      runId,
      ticketId,
      unsure,
      doubted.reason,
      at,
    );
}

/** The version of the grouping skill the story's grouping followed when it was recorded from a real run. */
const GROUPING_SKILL_VERSION = 'v1';
const GROUP_BRIEF_SKILL_VERSION = 'v1';

/**
 * A look for the same problem that ran on a demo ticket, as a finished run: the last ticket of the story's grouping,
 * as it came in, found to report the same problem as the ones before it. Written through the same write a real run's
 * result goes through (`writeSimilarOutcome`), so the tickets stand in one group and each shows the others on its
 * Agent card, with the tasks they are linked to. On the word of whoever turned the agents on, as a real run is. The
 * run is the ticket's, and is tracked by its own id too, for the group it wrote to go with it.
 *
 * It keeps its process as a real run does: the skill it followed and the other recent tickets it was compared with,
 * which are those a run would read now (`similarSubject`), the story's being among them.
 */
async function recordGrouping(
  connection: DatabaseConnection,
  context: DemoImportContext,
  grouping: DemoGrouping,
  tickets: ReadonlyMap<string, string>,
): Promise<void> {
  const ticketIds = grouping.tickets
    .map((key) => tickets.get(key))
    .filter((id): id is string => Boolean(id));
  if (ticketIds.length < 2) return;
  const ticketId = ticketIds.at(-1)!;
  const others = ticketIds.slice(0, -1);
  const at = hoursAgo(context, grouping.hoursAgo);
  const setting = await readSetting(connection, 'agent');
  const slash = grouping.model.indexOf('/');
  const runId = sortableId();
  const subject = await similarSubject(connection, ticketId, context.now);
  const compared = [
    ...new Set([
      ...(subject?.candidates.map((ticket) => ticket.id) ?? []),
      ...others,
    ]),
  ];
  const trace: AgentTrace = {
    instruction: {
      skill: 'ticket-grouping',
      skillVersion: GROUPING_SKILL_VERSION,
      settingVersion: setting.version,
      backgroundIncluded: false,
      inputs: { ticketIds: compared },
    },
    steps: [],
  };
  traceRead(trace, 'read_ticket', [{ type: 'ticket', id: ticketId }]);
  traceRead(
    trace,
    'read_recent_tickets',
    compared.map((id) => ({ type: 'ticket' as const, id })),
  );
  const result = { theme: grouping.theme, tickets: others.length };
  await connection.query
    .insertInto('supportAgentRuns')
    .values({
      id: runId,
      capability: 'grouping',
      ticketId,
      status: 'succeeded',
      settingVersion: setting.version,
      authorizedById: setting.updatedById,
      modelService: grouping.model.slice(0, slash),
      model: grouping.model.slice(slash + 1),
      skillVersion: GROUPING_SKILL_VERSION,
      attempts: 1,
      nextAttemptAt: at,
      trigger: 'ticketCreated',
      result: JSON.stringify({ ...result, added: 0 }),
      trace: JSON.stringify(trace),
      createdAt: at,
      startedAt: at,
      finishedAt: at,
    })
    .execute();
  const written = await writeSimilarOutcome(
    connection,
    runId,
    ticketId,
    {
      theme: grouping.theme,
      reason: grouping.reason,
      ticketIds: others,
      // Only a finding that is sure is a group: the three describe one distinctive symptom after one upgrade.
      confidence: 'certain',
    },
    at,
  );
  await connection.query
    .updateTable('supportAgentRuns')
    .set({ result: JSON.stringify({ ...result, added: written?.added ?? 0 }) })
    .where('id', '=', runId)
    .execute();
  await track(connection, 'supportAgentRuns', [runId]);
  if (written) await recordGroupBrief(connection, written.groupId, grouping);
}

/**
 * The story's week summed up as the weekly insight run does it: a finished run at the import's moment, so the next one
 * is due a week on, and the week it keeps (`writeInsightOutcome`), counted and its jumps found from the tickets here
 * now (`insightSubject`), with the recorded themes. Tracked, as it is of no one ticket; the week goes with it.
 */
async function recordInsight(
  connection: DatabaseConnection,
  context: DemoImportContext,
  insight: DemoInsight,
  tickets: ReadonlyMap<string, string>,
): Promise<void> {
  const at = context.now;
  const setting = await readSetting(connection, 'agent');
  const slash = insight.model.indexOf('/');
  const runId = sortableId();
  const subject = await insightSubject(connection, at);
  const themes = insight.themes.map((theme) => ({
    theme: theme.theme,
    note: theme.note,
    ticketIds: theme.tickets
      .map((key) => tickets.get(key))
      .filter((id): id is string => Boolean(id)),
  }));
  const trace: AgentTrace = {
    instruction: {
      skill: 'weekly-insight',
      skillVersion: insight.skillVersion,
      settingVersion: setting.version,
      backgroundIncluded: false,
    },
    steps: [],
  };
  await connection.query
    .insertInto('supportAgentRuns')
    .values({
      id: runId,
      capability: 'insight',
      ticketId: null,
      status: 'succeeded',
      settingVersion: setting.version,
      authorizedById: setting.updatedById,
      modelService: insight.model.slice(0, slash),
      model: insight.model.slice(slash + 1),
      skillVersion: insight.skillVersion,
      attempts: 1,
      nextAttemptAt: at,
      trigger: 'schedule',
      result: JSON.stringify({
        tickets: subject.tickets,
        themes: themes.map((theme) => ({
          theme: theme.theme,
          tickets: theme.ticketIds.length,
        })),
        spikes: subject.spikes.length,
      }),
      trace: JSON.stringify(trace),
      createdAt: at,
      startedAt: at,
      finishedAt: at,
    })
    .execute();
  await writeInsightOutcome(connection, runId, { ...subject, themes }, at);
  await track(connection, 'supportAgentRuns', [runId]);
}

/**
 * A look that joins a group that was there queues the group's description to be written again (`queueGroupBrief`).
 * The demo asks no model: that run is finished here with what a real run of the shipped skill wrote, as the run
 * finishes it, and tracked, since it is of no one ticket. Where the story recorded none, it is not left waiting.
 */
async function recordGroupBrief(
  connection: DatabaseConnection,
  groupId: string,
  grouping: DemoGrouping,
): Promise<void> {
  const queued = await connection.query
    .selectFrom('supportAgentRuns')
    .select(['id', 'createdAt'])
    .where('capability', '=', 'groupBrief')
    .where('sourceEntryId', '=', groupId)
    .where('status', '=', 'queued')
    .execute();
  if (!queued.length) return;
  const ids = queued.map((run) => str(run.id));
  if (!grouping.brief) {
    await connection.query
      .deleteFrom('supportAgentRuns')
      .where('id', 'in', ids)
      .execute();
    return;
  }
  const standing = await connection.query
    .selectFrom('supportAgentSuggestions')
    .select('ticketId')
    .where('action', '=', 'linkTask')
    .where('value', '=', groupId)
    .where('status', 'in', [...IN_GROUP])
    .orderBy('createdAt')
    .execute();
  const ticketIds = [...new Set(standing.map((one) => str(one.ticketId)))];
  const slash = grouping.brief.model.indexOf('/');
  const at = queued[0].createdAt;
  const trace: AgentTrace = {
    instruction: {
      skill: 'group-brief',
      skillVersion: GROUP_BRIEF_SKILL_VERSION,
      settingVersion: (await readSetting(connection, 'agent')).version,
      backgroundIncluded: false,
      inputs: { ticketIds },
    },
    steps: [],
  };
  traceRead(
    trace,
    'read_recent_tickets',
    ticketIds.map((id) => ({ type: 'ticket' as const, id })),
  );
  await connection.query
    .updateTable('supportAgentGroups')
    .set({ reason: grouping.brief.text })
    .where('id', '=', groupId)
    .execute();
  await connection.query
    .updateTable('supportAgentRuns')
    .set({
      status: 'succeeded',
      modelService: grouping.brief.model.slice(0, slash),
      model: grouping.brief.model.slice(slash + 1),
      skillVersion: GROUP_BRIEF_SKILL_VERSION,
      attempts: 1,
      result: JSON.stringify({
        groupId,
        tickets: ticketIds.length,
        written: true,
        text: grouping.brief.text,
      }),
      trace: JSON.stringify(trace),
      startedAt: at,
      finishedAt: at,
    })
    .where('id', 'in', ids)
    .execute();
  await track(connection, 'supportAgentRuns', ids);
}

/** One step of a ticket's story, written as the entries route and the lifecycle routes write it. */
async function runStep(
  connection: DatabaseConnection,
  context: DemoImportContext,
  ticketId: string,
  step: DemoStep,
  who: {
    at: Date;
    actorId: string;
    /** The contact's account on a portal ticket: the customer writes their own messages. */
    portalUser: string | undefined;
    /** The contact's portal account, if they have one. */
    contactUser: string | undefined;
    /**
     * A customer message the customer wrote where it came, not recorded by a colleague: by mail on an email ticket, in
     * the group on a ticket from one.
     */
    viaMail?: boolean;
    /** The ticket came from a group, where its replies go. */
    inChat?: boolean;
  },
): Promise<string | undefined> {
  const { at, actorId } = who;
  const runtime = context.runtime;
  const fire = (
    transition: string,
    input: Record<string, string> = {},
    actor = actorId,
  ) =>
    runtime.fire(TICKET_LIFECYCLE, ticketId, transition, {
      actor: { id: actor },
      manual: true,
      input,
      transaction: connection,
    });
  switch (step.kind) {
    case 'assign':
    case 'participants':
      return;
    case 'note':
      await appendEntry(connection, {
        ticketId,
        at,
        type: 'note',
        actorType: 'person',
        actorId,
        content: step.text,
        customerVisible: false,
      });
      // As the entries route has it: a ticket the portal does not show has no reply, and a note is the response. A
      // ticket from a group is answered in the group.
      if (!who.portalUser && !who.inChat) {
        const row = await ticketRow(connection, ticketId);
        const changes = slaOnReply(slaPolicyOfRow(row), slaRecordOf(row), at);
        await recordEndedNextResponse(connection, row, at);
        if (
          !(await updateTicketIf(
            connection,
            ticketId,
            Number(row.lifecycleVersion),
            { ...(changes ? slaValues(changes) : {}), updatedAt: at },
          ))
        )
          throw new Error('A demo ticket changed while a note was written.');
      }
      return;
    case 'reply':
    case 'customer': {
      const customer = step.kind === 'customer';
      const own = customer && (who.portalUser || who.viaMail);
      // What the customer says where they cannot write themselves (a ticket entered by hand, by phone) is the note of
      // the colleague who took it, as colleagues no longer write as the customer; one that came by mail, in a group or
      // on the portal is the contact's own, under their portal account if they have one.
      const relayed = customer && !own;
      const entry = await appendEntry(connection, {
        ticketId,
        at,
        type: relayed ? 'note' : customer ? 'customerMessage' : 'reply',
        actorType: own ? 'customer' : 'person',
        actorId: own ? (who.portalUser ?? who.contactUser ?? null) : actorId,
        content: relayed
          ? context.content.relayedCustomer.replace('{{text}}', step.text)
          : step.text,
        customerVisible: !relayed,
        askAgents: false,
      });
      // A reply translated before it went: what the colleague wrote, in the team's language, for the team only.
      if (step.kind === 'reply' && step.original)
        await connection.query
          .updateTable('ticketEntries')
          .set({
            originalContent: step.original,
            originalLanguage: context.content.language,
          })
          .where('id', '=', str(entry.id))
          .execute();
      let row = await ticketRow(connection, ticketId);
      if (customer && row.status === 'paused') {
        await runtime.fire(TICKET_LIFECYCLE, ticketId, 'customerReplied', {
          actor: { id: who.portalUser ?? actorId },
          transaction: connection,
        });
        row = await ticketRow(connection, ticketId);
      }
      const policy = slaPolicyOfRow(row);
      const changes = customer
        ? slaOnCustomerMessage(policy, slaRecordOf(row), at)
        : slaOnReply(policy, slaRecordOf(row), at);
      if (!customer) await recordEndedNextResponse(connection, row, at);
      if (
        !(await updateTicketIf(
          connection,
          ticketId,
          Number(row.lifecycleVersion),
          { ...(changes ? slaValues(changes) : {}), updatedAt: at },
        ))
      )
        throw new Error('A demo ticket changed while a message was written.');
      return str(entry.id);
    }
    case 'pause': {
      const substatus = await substatusId(connection, 'paused', step.substatus);
      await fire(
        'pause',
        substatus
          ? {
              substatusId: substatus,
              ...(step.substatus === 'scheduled'
                ? {
                    pausedUntil: new Date(
                      context.now.getTime() + (step.untilHours ?? 24) * HOUR,
                    ).toISOString(),
                  }
                : {}),
            }
          : {},
      );
      return;
    }
    case 'complete': {
      const substatus = step.substatus
        ? await substatusId(connection, 'done', step.substatus)
        : null;
      await fire('complete', substatus ? { substatusId: substatus } : {});
      return;
    }
    case 'customerResolved':
      if (who.contactUser)
        await runtime.fire(TICKET_LIFECYCLE, ticketId, 'customerResolved', {
          actor: { id: who.contactUser },
          transaction: connection,
        });
      else await fire('complete');
      return;
    case 'autoClose':
      // An installation that has turned this off, or waits longer, leaves the ticket waiting for the customer.
      try {
        await runtime.fire(TICKET_LIFECYCLE, ticketId, 'autoClose', {
          actor: SYSTEM_ACTOR,
          transaction: connection,
        });
      } catch (error) {
        if (!(error instanceof LifecycleError)) throw error;
      }
      return;
    case 'reopen':
      await fire('reopen');
      return;
  }
}
