// Writes the demo dataset's story through the support feature's own services: accounts through user management,
// tickets, tasks and approvals created and moved through their lifecycles on a runtime whose clock the story sets,
// timeline entries through `appendEntry`, SLA timers through the same functions the entries route uses. Every record
// it creates is tracked (`supportDemoRecords`) in the transaction that creates it, so removal finds exactly them.

import { randomUUID } from 'node:crypto';
import { DEMO_DISCORD_BOT_ID } from '../../providers/support-discord/demo-gateway.js';
import { DISCORD_APP_ID } from '../../providers/support-discord/service.js';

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
import { DEMO_SLACK_BOT_ID } from '../../providers/support-slack/demo-gateway.js';
import { SLACK_APP_ID } from '../../providers/support-slack/service.js';
import { DEMO_FEISHU_BOT_OPEN_ID } from '../../providers/support-feishu/demo-gateway.js';
import { FEISHU_APP_ID } from '../../providers/support-feishu/service.js';
import { GITHUB_NOT_FOUND } from '../../providers/support-github/gateway.js';
import { demoIssue } from '../../providers/support-github/demo-gateway.js';
import { GITHUB_PLATFORM } from '../../providers/support-github/service.js';
import { writeFollowing as writeFollowingOn } from '../../providers/support-external/service.js';
import { demoJiraIssue } from '../../providers/support-jira/demo-gateway.js';
import { JIRA_NOT_FOUND } from '../../providers/support-jira/gateway.js';
import { JIRA_PLATFORM } from '../../providers/support-jira/service.js';
import { demoStudioIssue } from '../../providers/support-studio/demo-gateway.js';
import { STUDIO_NOT_FOUND } from '../../providers/support-studio/gateway.js';
import { STUDIO_PLATFORM } from '../../providers/support-studio/service.js';
import { demoLinearIssue } from '../../providers/support-linear/demo-gateway.js';
import { LINEAR_NOT_FOUND } from '../../providers/support-linear/gateway.js';
import { LINEAR_PLATFORM } from '../../providers/support-linear/service.js';
import { TASK_LIFECYCLE } from '../../lifecycles/tasks.js';
import { TICKET_LIFECYCLE } from '../../lifecycles/tickets.js';
import { createApproval, submitApproval } from '../approvals.js';
import { markCustomerAccount, syncPortalAccount } from '../portal.js';
import { storeCompanyLogo } from '../files.js';
import { recordEndedNextResponse } from '../next-responses.js';
import { slaOnCustomerMessage, slaOnReply, slaSchedule } from '../sla.js';
import { appendTaskEntry, createTask } from '../tasks.js';
import { writeSimilarOutcome } from '../agent-runs.js';
import { type AgentTrace, traceRead } from '../agent-trace.js';
import { applyTriage } from '../triage-apply.js';
import {
  slaPolicyOfRow,
  slaRecordOf,
  slaValues,
  sortableId,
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
import { addDays, localDate, normalizePhone } from '../values.js';
import type {
  DemoContent,
  DemoGrouping,
  DemoInvestigation,
  DemoStep,
  DemoTicket,
  DemoTriage,
  ServiceKey,
  StaffKey,
} from './content/index.js';
import {
  createDemoGroups,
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
  writeTranslation,
} from '../../providers/support-agents/translate.js';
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
import { importAgentBackground } from './agent-background.js';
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
  /**
   * Makes the demo's GitHub connection when the installation has none, inside the import's transaction; its id, or
   * nothing when one is there or none can be made. Absent, the demo's GitHub tasks stand without a connection.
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
  /** The corresponding Feishu service account, reused after disconnect. */
  readonly feishuAccount?: () => Promise<string | null>;
  /** Makes the demo's Feishu connection with that account, inside the import's transaction; its id, or nothing. */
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
      'The demo Agent background was not saved: settings changed.',
      {},
    );
  const staff = await createStaff(context);
  // Without an administrator to give them to, their tickets go to the demo's supervisor.
  const admin = await findAdministrator(context);
  staff.set('admin', admin ?? staff.get('supervisor')!);
  await context.progress(10);

  const { tags, services, companies, contacts, portalUsers, customers } =
    await database.transaction((connection) =>
      createCustomers(connection, context, staff),
    );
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
  if (feishuAccount && context.feishuConnection)
    await database.transaction(async (connection) => {
      const id = await context.feishuConnection!(connection, {
        serviceUserId: feishuAccount,
        botName: content.feishu.botName,
      });
      if (id) await track(connection, 'supportFeishuApps', [id]);
    });
  const feishuApp = await database
    .connection()
    .query.selectFrom('supportFeishuApps')
    .select(['serviceUserId', 'botOpenId', 'botName'])
    .where('id', '=', FEISHU_APP_ID)
    .executeTakeFirst();
  const discordAccount = await context.discordAccount?.();
  if (discordAccount && context.discordConnection)
    await database.transaction(async (connection) => {
      const id = await context.discordConnection!(connection, {
        serviceUserId: discordAccount,
        ...content.discord,
      });
      if (id) await track(connection, 'supportDiscordApps', [id]);
    });
  const discordApp = await database
    .connection()
    .query.selectFrom('supportDiscordApps')
    .select(['serviceUserId', 'botUserId', 'botName'])
    .where('id', '=', DISCORD_APP_ID)
    .executeTakeFirst();
  const slackAccount = await context.slackAccount?.();
  if (slackAccount && context.slackConnection)
    await database.transaction(async (connection) => {
      const id = await context.slackConnection!(connection, {
        serviceUserId: slackAccount,
        ...content.slack,
      });
      if (id) await track(connection, 'supportSlackApps', [id]);
    });
  const slackApp = await database
    .connection()
    .query.selectFrom('supportSlackApps')
    .select(['serviceUserId', 'botUserId', 'botName'])
    .where('id', '=', SLACK_APP_ID)
    .executeTakeFirst();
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
          openId: str(feishuApp?.botOpenId) || DEMO_FEISHU_BOT_OPEN_ID,
          name: str(feishuApp?.botName) || content.feishu.botName,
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
  };
  // The customers' own systems, before the tickets some of them created.
  const apiClients = await createDemoApiClients(context, companies, staff);
  await context.progress(25);

  const tickets = new Map<string, string>();
  for (const [index, ticket] of content.tickets.entries()) {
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

  if (context.githubConnection)
    await database.transaction(async (connection) => {
      const id = await context.githubConnection!(connection);
      if (id) await track(connection, 'supportGithubApps', [id]);
    });
  if (context.linearConnection)
    await database.transaction(async (connection) => {
      const id = await context.linearConnection!(connection);
      if (id) await track(connection, 'supportLinearApps', [id]);
    });
  if (context.jiraConnection)
    await database.transaction(async (connection) => {
      const id = await context.jiraConnection!(connection);
      if (id) await track(connection, 'supportJiraApps', [id]);
    });
  if (context.studioConnection)
    await database.transaction(async (connection) => {
      const id = await context.studioConnection!(connection);
      if (id) await track(connection, 'supportStudioApps', [id]);
    });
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
          await connection.repository('tasks').updateMany({
            filter: { id },
            values: { externalUpdatedAt: done, syncedAt: done },
          });
      }
    });
  // After the tickets and the tasks with their links, which the card shows beside each ticket of the group.
  for (const grouping of content.groupings ?? [])
    await database.transaction((connection) =>
      recordGrouping(connection, context, grouping, tickets),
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
  await importArticles(context, staff.get('supervisor')!.userId);
  await importSources(context, staff.get('supervisor')!.userId);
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
): Promise<void> {
  const { docs } = context.knowledge;
  const reader = { userId: supervisorId };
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
    }
  }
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
  await writeFollowingOn(
    connection,
    platform,
    row!,
    { ...issue, assignee: assignee ?? null },
    created,
    ownerId,
  );
  if (lost)
    await connection.repository('tasks').updateMany({
      filter: { id: taskId },
      values: {
        syncStatus: 'failed',
        syncError: notFound,
        syncedAt: context.now,
      },
    });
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

async function createCustomers(
  connection: DatabaseConnection,
  context: DemoImportContext,
  staff: Map<StaffKey, DemoAccount>,
): Promise<Customers> {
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
    const { record } = await connection.repository('companies').createOne({
      values: {
        id: randomUUID(),
        name: company.name,
        shortName: company.shortName,
        type: company.type,
        industry: company.industry,
        country: 'CN',
        state: company.state,
        city: company.city,
        address: company.address,
        website: company.website,
        linkedin: company.linkedin,
        employees: company.employees,
        annualRevenue: company.annualRevenue,
        currency: company.annualRevenue === null ? null : 'CNY',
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
  const portalUsers = new Map<string, string>();
  const customers: DemoAccount[] = [];
  const accounts = context.accounts.withConnection(connection);
  for (const contact of content.contacts) {
    const company = companies.get(contact.company)!;
    const email = contact.email?.trim().toLowerCase() ?? null;
    const { record } = await connection.repository('contacts').createOne({
      values: {
        id: randomUUID(),
        name: contact.name,
        companyId: str(company.id),
        phone: contact.phone ? normalizePhone(contact.phone) : null,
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
    // The portal account an earlier import made is linked again; any other account at that address stops the import.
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
    if (!portal.userId) continue;
    await markCustomerAccount(connection, portal.userId);
    await accounts.resetPassword(portal.userId, demoPasswordOf(email));
    await connection.query
      .updateTable('contacts')
      .set({ portalAccess: portal.portalAccess, userId: portal.userId })
      .where('id', '=', str(record.id))
      .execute();
    await track(connection, 'user', [portal.userId]);
    portalUsers.set(contact.key, portal.userId);
    customers.push({
      userId: portal.userId,
      username: null,
      email,
      name: contact.name,
      role: 'customer',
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
  return { tags, services, companies, contacts, portalUsers, customers };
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
    replies.map((row) => [str(row.ticketId), new Date(str(row.at)).getTime()]),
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
  const inChat =
    ['feishu', 'slack', 'discord'].includes(ticket.source) && Boolean(group);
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
        ticket.source === 'feishu' ||
        ticket.source === 'slack' ||
        ticket.source === 'discord' ||
        ticket.source === 'form'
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
    const first = await appendEntry(
      connection,
      {
        ticketId: id,
        // Just after the ticket is created, as processing writes it, so the timeline reads in that order.
        at: new Date(created.getTime() + 1000),
        type: 'customerMessage',
        actorType: 'customer',
        actorId: refs.portalUsers.get(ticket.contact) ?? null,
        content: ticket.description,
        customerVisible: true,
      },
      { translate: false },
    );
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
  if (ticket.investigation)
    await recordInvestigation(connection, id, ticket.investigation, {
      at: after(context, created, ticket.investigation.at),
      companyId: str(company.id),
    });
  return id;
}

/** The version of the triage skill the story's triage followed when it was recorded from a real run. */
const TRIAGE_SKILL_VERSION = 'v5';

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
      skillVersion: TRIAGE_SKILL_VERSION,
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
      skillVersion: TRIAGE_SKILL_VERSION,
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
  );
  await connection.query
    .updateTable('supportAgentRuns')
    .set({ result: JSON.stringify({ ...result, applied }) })
    .where('id', '=', runId)
    .execute();
}

/** The version of the investigation skill the story's investigation followed when it was recorded from a real run. */
const INVESTIGATION_SKILL_VERSION = 'v3';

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
      skillVersion: INVESTIGATION_SKILL_VERSION,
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
      skillVersion: INVESTIGATION_SKILL_VERSION,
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
        summary: investigation.summary,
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

/** The version of the grouping skill the story's grouping followed when it was recorded from a real run. */
const GROUPING_SKILL_VERSION = 'v1';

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
      const entry = await appendEntry(
        connection,
        {
          ticketId,
          at,
          type: relayed ? 'note' : customer ? 'customerMessage' : 'reply',
          actorType: own ? 'customer' : 'person',
          actorId: own ? (who.portalUser ?? who.contactUser ?? null) : actorId,
          content: relayed
            ? context.content.relayedCustomer.replace('{{text}}', step.text)
            : step.text,
          customerVisible: !relayed,
        },
        { translate: false },
      );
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
