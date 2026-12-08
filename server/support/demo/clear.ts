// Removes the demo dataset: exactly the records an import tracked and what hangs off them, never anything else.
//
// - Companies and contacts go with what belongs to them: their contacts, service terms and tickets (a ticket someone
//   added to a demo company by hand belongs to it too), the tickets' timeline, tags, participants, task links and
//   approvals, and the files attached to any of these.
// - A tracked task is deleted through `deleteTask`, so a real ticket it was linked to keeps a note that it went.
// - A tracked service or tag stays when something outside the dataset uses it (a real company's term, a real ticket).
// - The lifecycle log and parameter usages of the deleted tickets, tasks and approvals, and the inbox notices about
//   them or for the demo accounts (with their in-app items), are deleted.
// - Demo accounts are disabled, not deleted: user management keeps a deleted account's username and address, and this
//   application does not configure account deletion. The next import enables them again.
// It works from ids, so records edited or deleted by hand since the import are no obstacle, and it can run again
// after a failure.

import type { Knowledge } from '@nocobase/app-plugin-knowledge/server/tokens';
import { removeUserApiKeys } from '@nocobase/app-plugin-api-keys/server';
import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import type { UserManagementService } from '@nocobase/app-plugin-users/server/tokens';
import type { InAppStore } from '@nocobase/app-plugin-notification-in-app/server';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { parameterIdentity } from '@nocobase/lifecycle';

import { APPROVAL_LIFECYCLE } from '../../lifecycles/approvals.js';
import { TASK_LIFECYCLE } from '../../lifecycles/tasks.js';
import { TICKET_LIFECYCLE } from '../../lifecycles/tickets.js';
import { LIFECYCLE_PARAMETER_SCOPE } from '../../providers/lifecycles.js';
import { deleteFiles, FILES_COLLECTION } from '../files.js';
import { removeSource } from '../knowledge-sources/sync.js';
import { deleteTask, unlinkTask } from '../tasks.js';
import { restartEmptyNumbering } from '../tickets.js';
import { parseJson } from '../ticket-rows.js';
import { chunks, isDemoEmail, SUPERVISOR_ROLE, trackedIds } from './records.js';
import { DEMO_GITHUB_LOGIN } from '../../providers/support-github/demo-gateway.js';
import { removeDemoTracker } from './clear-trackers.js';
import { DEMO_JIRA_LOGIN } from '../../providers/support-jira/demo-gateway.js';
import { DEMO_STUDIO_LOGIN } from '../../providers/support-studio/demo-gateway.js';
import { DEMO_LINEAR_LOGIN } from '../../providers/support-linear/demo-gateway.js';
import { DEMO_DISCORD_BOT_ID } from '../../providers/support-discord/demo-gateway.js';
import {
  SUPPORT_DISCORD_CONNECTIONS,
  supportDiscordApp,
} from '../discord-connection.js';
import { DEMO_SLACK_BOT_ID } from '../../providers/support-slack/demo-gateway.js';
import { DEMO_FEISHU_BOT_OPEN_ID } from '../../providers/support-feishu/demo-gateway.js';
import {
  SUPPORT_CHANNEL_CONNECTIONS,
  supportChannelApp,
} from '../channel-connection.js';
import { DEMO_TEAMS_APP_ID } from '../../providers/support-teams/demo-gateway.js';
import { DEMO_WECHAT_CORP_ID } from '../../providers/support-wechat/demo-gateway.js';
import { DEMO_WHATSAPP_PHONE_NUMBER_ID } from '../../providers/support-whatsapp/demo-gateway.js';
import { IM_CHAT_CONTACTS } from '../../providers/support-im/values.js';
import { readSetting, saveSetting } from '../settings.js';
import {
  removeRules,
  RULES_TABLE,
  SENDS_TABLE,
} from '../channel-notifications.js';
import { clearAgentBackground } from './agent-background.js';

type Row = Record<string, unknown>;

/**
 * How each demo chat connection is told from one of one's own: the setting only the demo's made-up app, account or
 * number has; the plugin's table that keeps something for it; and the column of support's row saying when it was
 * last heard from.
 */
const DEMO_CHAT_CONNECTIONS: readonly {
  readonly platform: 'teams' | 'wechat' | 'whatsapp';
  readonly setting: string;
  readonly value: string;
  readonly kept?: string;
  readonly heard?: string;
}[] = [
  {
    platform: 'teams',
    setting: 'appId',
    value: DEMO_TEAMS_APP_ID,
    heard: 'lastActivityAt',
  },
  {
    platform: 'wechat',
    setting: 'corpId',
    value: DEMO_WECHAT_CORP_ID,
    kept: 'wechatCursors',
  },
  {
    platform: 'whatsapp',
    setting: 'phoneNumberId',
    value: DEMO_WHATSAPP_PHONE_NUMBER_ID,
    kept: 'whatsappTemplates',
    heard: 'lastWebhookAt',
  },
];

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number'
      ? String(value)
      : '';

export interface DemoClearContext {
  readonly database: DatabaseManager;
  readonly users: UserManagementService;
  readonly accounts: UserAdministrationService;
  readonly inApp: InAppStore | undefined;
  /** The articles go back into the archive through it: the plugin deletes none. */
  readonly knowledge: Knowledge;
  /** Who removes it: the person taking the dataset away, named on the timelines of real records it touches. */
  readonly actorId: string;
  readonly progress: (percent: number) => Promise<void>;
  readonly warn: (message: string, details: Record<string, unknown>) => void;
}

/** The ids of `column` of the rows of `table` whose `where` column is in `values`. */
async function idsWhere(
  connection: DatabaseConnection,
  table: string,
  where: string,
  values: readonly string[],
  column = 'id',
): Promise<string[]> {
  const found: string[] = [];
  for (const part of chunks(values))
    for (const row of await connection.query
      .selectFrom(table)
      .select(column)
      .where(where, 'in', part)
      .execute())
      found.push(str(row[column]));
  return [...new Set(found)];
}

async function deleteWhere(
  connection: DatabaseConnection,
  table: string,
  column: string,
  values: readonly string[],
): Promise<void> {
  for (const part of chunks(values))
    await connection.query
      .deleteFrom(table)
      .where(column, 'in', part)
      .execute();
}

const union = (...lists: readonly (readonly string[])[]): string[] => [
  ...new Set(lists.flat()),
];

export async function clearDemo(context: DemoClearContext): Promise<void> {
  const { database } = context;
  const background = await clearAgentBackground(
    database.connection(),
    context.actorId,
  );
  if (background === 'stale')
    context.warn(
      'The demo Agent settings were not cleared: settings changed.',
      {},
    );
  const tracked = await trackedIds(database.connection());
  const root = database.connection();

  const companies = tracked.companies;
  const contacts = union(
    tracked.contacts,
    await idsWhere(root, 'contacts', 'companyId', companies),
  );
  const tickets = union(
    tracked.tickets,
    await idsWhere(root, 'tickets', 'companyId', companies),
    await idsWhere(root, 'tickets', 'contactId', contacts),
  );
  const approvals = union(
    tracked.approvals,
    await idsWhere(root, 'approvals', 'ticketId', tickets),
  );
  const tasks = tracked.tasks;
  // Read before the tasks go: deleting a task deletes its entries, whose files are found by them.
  const taskEntries = await idsWhere(root, 'taskEntries', 'taskId', tasks);

  // Tasks first, through the domain: a real ticket linked to one keeps a note on its timeline.
  await database.transaction(async (connection) => {
    for (const part of chunks(tasks)) {
      const rows = await connection.query
        .selectFrom('tasks')
        .selectAll()
        .where('id', 'in', part)
        .execute();
      for (const task of rows)
        await deleteTask(connection, task, context.actorId);
    }
    // A real task linked to a demo ticket loses only the link, said on its own timeline.
    for (const part of chunks(tickets)) {
      const links = await connection.query
        .selectFrom('ticketTaskLinks')
        .select(['ticketId', 'taskId'])
        .where('ticketId', 'in', part)
        .execute();
      for (const link of links) {
        const [ticket, task] = await Promise.all([
          connection.query
            .selectFrom('tickets')
            .select(['id', 'number', 'title'])
            .where('id', '=', str(link.ticketId))
            .executeTakeFirst(),
          connection.query
            .selectFrom('tasks')
            .selectAll()
            .where('id', '=', str(link.taskId))
            .executeTakeFirst(),
        ]);
        if (ticket && task)
          await unlinkTask(connection, ticket, task, context.actorId);
      }
    }
  });
  await context.progress(20);

  // Their files: on the tickets and their entries, the approvals, the companies and their logos, the tasks and their
  // entries.
  await database.transaction(async (connection) => {
    const owners: [string, string[]][] = [
      ['ticket', tickets],
      [
        'ticketEntry',
        await idsWhere(connection, 'ticketEntries', 'ticketId', tickets),
      ],
      ['approval', approvals],
      ['company', companies],
      // A logo someone uploaded to a demo company; the company row, and its `logoFileId`, go below.
      ['companyLogo', companies],
      ['task', tasks],
      ['taskEntry', taskEntries],
    ];
    for (const [ownerType, ids] of owners)
      for (const part of chunks(ids)) {
        const rows = await connection.query
          .selectFrom(FILES_COLLECTION)
          .selectAll()
          .where('ownerType', '=', ownerType)
          .where('ownerId', 'in', part)
          .execute();
        await deleteFiles(connection, rows, context.warn);
      }
  });
  await context.progress(35);

  // Inbox notices about the records or for the demo accounts, and the in-app items they became.
  const subjects = union(tickets, tasks, approvals, companies);
  const notices: Row[] = [];
  for (const part of chunks(subjects))
    notices.push(
      ...(await root.query
        .selectFrom('supportNotices')
        .select(['id', 'notificationId'])
        .where('subjectId', 'in', part)
        .execute()),
    );
  for (const part of chunks(tracked.user))
    notices.push(
      ...(await root.query
        .selectFrom('supportNotices')
        .select(['id', 'notificationId'])
        .where('userId', 'in', part)
        .execute()),
    );
  const notifications = union(
    notices.map((notice) => str(notice.notificationId)).filter(Boolean),
  );
  const items: Row[] = [];
  for (const part of chunks(notifications))
    items.push(
      ...(await root.query
        .selectFrom('notificationInAppItems')
        .select(['id', 'userId'])
        .where('notificationId', 'in', part)
        .execute()),
    );
  for (const part of chunks(tracked.user))
    items.push(
      ...(await root.query
        .selectFrom('notificationInAppItems')
        .select(['id', 'userId'])
        .where('userId', 'in', part)
        .execute()),
    );
  const seen = new Set<string>();
  for (const item of items) {
    const id = str(item.id);
    if (seen.has(id)) continue;
    seen.add(id);
    // Through the plugin's store, as a person deleting it from their inbox would; directly without the plugin.
    if (context.inApp)
      await context.inApp.update({
        id,
        userId: str(item.userId),
        action: 'delete',
      });
    else
      await root.query
        .deleteFrom('notificationInAppItems')
        .where('id', '=', id)
        .execute();
  }
  await deleteWhere(
    root,
    'supportNotices',
    'id',
    union(notices.map((notice) => str(notice.id))),
  );
  await context.progress(50);

  // The business records, children first.
  const portalAccounts = await idsWhere(
    root,
    'contacts',
    'id',
    contacts,
    'userId',
  );
  await database.transaction(async (connection) => {
    for (const table of [
      'supportMailDeliveries',
      'supportMailFollowers',
      'supportMailThreads',
      'supportMailMessages',
    ] as const) {
      await deleteWhere(connection, table, 'ticketId', tickets);
      await deleteWhere(connection, table, 'id', tracked[table]);
      if (table !== 'supportMailFollowers')
        await deleteWhere(
          connection,
          table,
          'mailboxId',
          tracked.supportMailboxes,
        );
    }
    await deleteWhere(
      connection,
      'supportMailFollowers',
      'contactId',
      contacts,
    );
    // The web form's requests: the demo's, and any a demo ticket came from.
    await deleteWhere(connection, 'supportFormRequests', 'ticketId', tickets);
    await deleteWhere(
      connection,
      'supportFormRequests',
      'id',
      tracked.supportFormRequests,
    );
    // A web form answering from the demo mailbox, whether the import opened it or an administrator pointed it there:
    // closed, with no mailbox, as a new version of its settings, since the mailbox is going. One answering from a
    // mailbox of the administrator's own stays.
    const form = await readSetting(connection, 'webForm');
    if (
      form.values.mailboxId &&
      tracked.supportMailboxes.includes(form.values.mailboxId)
    )
      await saveSetting(
        connection,
        'webForm',
        { ...form.values, enabled: false, mailboxId: null },
        form.version,
        context.actorId,
      );
    await deleteWhere(
      connection,
      'supportMailboxes',
      'id',
      tracked.supportMailboxes,
    );
    // The demo's GitHub, Linear, Jira and NocoBase Studio connections go, as Disconnect does, unless credentials of
    // one's own were saved over them (which name their own account); support keeps each id for the next connection.
    // Each also goes under the account an import made before the demo's vendor was renamed (2026-12-08) named.
    for (const [platform, table, logins] of [
      [
        'github',
        'supportGithubConnections',
        [DEMO_GITHUB_LOGIN, 'nocobase-demo'],
      ],
      [
        'linear',
        'supportLinearConnections',
        [DEMO_LINEAR_LOGIN, 'demo@nocobase.demo.example'],
      ],
      [
        'jira',
        'supportJiraConnections',
        [DEMO_JIRA_LOGIN, 'demo@nocobase.demo.example'],
      ],
      [
        'studio',
        'supportStudioConnections',
        [DEMO_STUDIO_LOGIN, 'demo@nocobase.demo.example'],
      ],
    ] as const)
      await removeDemoTracker(
        connection,
        tracked.connections,
        platform,
        table,
        logins,
      );
    // An approval's comments and edits go with it.
    await deleteWhere(connection, 'approvalComments', 'approvalId', approvals);
    await deleteWhere(
      connection,
      'approvalActivities',
      'approvalId',
      approvals,
    );
    await deleteWhere(connection, 'approvals', 'id', approvals);
    // A run over many tickets belongs to none of them: the story's grouping goes by its own id, with the groups it
    // wrote and what it asked of each ticket's owner.
    for (const [table, column] of [
      ['supportAgentGroups', 'runId'],
      ['supportAgentSuggestions', 'runId'],
      ['supportAgentRuns', 'id'],
    ] as const)
      await deleteWhere(connection, table, column, tracked.supportAgentRuns);
    await deleteWhere(
      connection,
      'supportEvalRuns',
      'id',
      tracked.supportEvalRuns,
    );
    // A week summed up while the demo was there names its tickets and companies: it goes with them, and the run that
    // wrote it, since its themes and the companies whose tickets jumped would point at nothing once they are gone.
    // The next week is summed up from what is left.
    const demoTickets = new Set(tickets);
    const demoCompanies = new Set(companies);
    const cited = (
      await connection.query
        .selectFrom('supportInsights')
        .select(['id', 'runId', 'themes', 'spikes'])
        .execute()
    ).filter(
      (week) =>
        (parseJson<readonly { ticketIds?: unknown }[]>(week.themes) ?? []).some(
          (theme) =>
            Array.isArray(theme.ticketIds) &&
            theme.ticketIds.some((id) => demoTickets.has(str(id))),
        ) ||
        (parseJson<readonly { companyId?: unknown }[]>(week.spikes) ?? []).some(
          (spike) => demoCompanies.has(str(spike.companyId)),
        ),
    );
    await deleteWhere(
      connection,
      'supportInsights',
      'id',
      cited.map((week) => str(week.id)),
    );
    await deleteWhere(
      connection,
      'supportAgentRuns',
      'id',
      cited.map((week) => str(week.runId)).filter(Boolean),
    );
    for (const table of [
      'ticketEntries',
      'ticketNextResponses',
      'ticketTags',
      'ticketParticipants',
      'ticketTaskLinks',
      'portalTicketReads',
      'supportAssistantSessions',
      'supportKnowledgeGaps',
      'supportAgentSuggestions',
      'supportTranslations',
      'supportTextTranslations',
      'supportAgentRuns',
    ])
      await deleteWhere(connection, table, 'ticketId', tickets);
    await deleteWhere(connection, 'tickets', 'id', tickets);
    await deleteWhere(connection, 'companyServices', 'companyId', companies);
    await deleteWhere(
      connection,
      'companyServices',
      'id',
      tracked.companyServices,
    );
    // A group someone bound to a demo company goes back to unbound, and what hung off its tickets goes.
    if (tickets.length) {
      for (const table of [
        'messagingThreads',
        'messagingInbound',
        'messagingOutbound',
      ])
        for (const part of chunks(tickets))
          await connection.query
            .deleteFrom(table)
            .where('subjectType', '=', 'ticket')
            .where('subjectId', 'in', part)
            .execute();
    }
    await deleteWhere(connection, 'supportImPeople', 'contactId', contacts);
    await deleteWhere(connection, IM_CHAT_CONTACTS, 'contactId', contacts);
    // The demo's own groups, with everything said in them and owed to them, whatever ticket it went to.
    const groups = tracked.messagingChats.length
      ? await connection.query
          .selectFrom('messagingChats')
          .select(['platform', 'connectionId', 'chatId'])
          .where('id', 'in', [...tracked.messagingChats])
          .execute()
      : [];
    for (const group of groups)
      for (const table of [
        'messagingThreads',
        'messagingInbound',
        'messagingOutbound',
      ])
        await connection.query
          .deleteFrom(table)
          .where('platform', '=', str(group.platform))
          .where('connectionId', '=', str(group.connectionId))
          .where('chatId', '=', str(group.chatId))
          .execute();
    await deleteWhere(connection, IM_CHAT_CONTACTS, 'id', [
      ...tracked.messagingChats,
    ]);
    await deleteWhere(connection, 'messagingChats', 'id', [
      ...tracked.messagingChats,
    ]);
    // The demo's Feishu connection goes, as Disconnect does, unless an app of one's own was saved over it (which names
    // its own bot): its service account stays for the next connection, and support keeps its id.
    if (tracked.connections.length) {
      const demoFeishu = await supportChannelApp(connection, 'feishu');
      if (
        demoFeishu &&
        tracked.connections.includes(demoFeishu.id) &&
        demoFeishu.botUserId === DEMO_FEISHU_BOT_OPEN_ID
      ) {
        for (const table of ['connectionRuns', 'connectionWebhookEvents'])
          await connection.query
            .deleteFrom(table)
            .where('connectionId', '=', demoFeishu.id)
            .execute();
        await connection.query
          .deleteFrom('connections')
          .where('id', '=', demoFeishu.id)
          .execute();
      }
    }
    // The demo's Discord connection goes, as Disconnect does, unless a bot of one's own was saved over it; support
    // keeps its id for the next connection.
    if (tracked.connections.length) {
      const demoDiscord = await supportDiscordApp(connection);
      if (
        demoDiscord &&
        tracked.connections.includes(demoDiscord.id) &&
        demoDiscord.botUserId === DEMO_DISCORD_BOT_ID
      ) {
        for (const table of ['connectionRuns', 'connectionWebhookEvents'])
          await connection.query
            .deleteFrom(table)
            .where('connectionId', '=', demoDiscord.id)
            .execute();
        await connection.query
          .deleteFrom('connections')
          .where('id', '=', demoDiscord.id)
          .execute();
        await connection.query
          .updateTable(SUPPORT_DISCORD_CONNECTIONS)
          .set({ serviceUserId: null, updatedAt: new Date() })
          .where('id', '=', demoDiscord.id)
          .execute();
      }
    }
    // The demo's Slack connection goes the same way, unless tokens of one's own were saved over it (which name their own
    // bot); support keeps its id for the next connection.
    if (tracked.connections.length) {
      const demoSlack = await supportChannelApp(connection, 'slack');
      if (
        demoSlack &&
        tracked.connections.includes(demoSlack.id) &&
        demoSlack.botUserId === DEMO_SLACK_BOT_ID
      ) {
        // Its ticket push goes with it, and what the push posted through it from the notification log.
        await removeDemoPushes(connection, demoSlack.id);
        for (const table of ['connectionRuns', 'connectionWebhookEvents'])
          await connection.query
            .deleteFrom(table)
            .where('connectionId', '=', demoSlack.id)
            .execute();
        await connection.query
          .deleteFrom('connections')
          .where('id', '=', demoSlack.id)
          .execute();
        await connection.query
          .updateTable('supportSlackConnections')
          .set({ serviceUserId: null, updatedAt: new Date() })
          .where('id', '=', demoSlack.id)
          .execute();
      }
    }
    // The demo's Teams, WeCom and WhatsApp connections go the same way, each only while it is still the demo's made-up
    // app, account or number (one of one's own saved over it names its own), with what the plugin kept for it and when
    // support last heard from it; support keeps its id for the next connection.
    if (tracked.connections.length)
      for (const demo of DEMO_CHAT_CONNECTIONS) {
        const app = await supportChannelApp(connection, demo.platform);
        if (
          !app ||
          !tracked.connections.includes(app.id) ||
          app.settings[demo.setting] !== demo.value
        )
          continue;
        for (const table of [
          'connectionRuns',
          'connectionWebhookEvents',
          ...(demo.kept ? [demo.kept] : []),
        ])
          await connection.query
            .deleteFrom(table)
            .where('connectionId', '=', app.id)
            .execute();
        await connection.query
          .deleteFrom('connections')
          .where('id', '=', app.id)
          .execute();
        await connection.query
          .updateTable(SUPPORT_CHANNEL_CONNECTIONS[demo.platform])
          .set({
            serviceUserId: null,
            ...(demo.heard ? { [demo.heard]: null } : {}),
            updatedAt: new Date(),
          })
          .where('id', '=', app.id)
          .execute();
      }
    if (companies.length) {
      const bound = await connection.query
        .selectFrom('messagingChats')
        .select('id')
        .where('subjectType', '=', 'company')
        .where('subjectId', 'in', companies)
        .execute();
      await deleteWhere(
        connection,
        IM_CHAT_CONTACTS,
        'id',
        bound.map((row) => str(row.id)),
      );
      await connection.query
        .updateTable('messagingChats')
        .set({ subjectType: null, subjectId: null })
        .where('subjectType', '=', 'company')
        .where('subjectId', 'in', companies)
        .execute();
    }
    // API access someone gave a demo company goes with it, its keys first.
    const apiClients = companies.length
      ? await connection.query
          .selectFrom('supportApiClients')
          .select('serviceUserId')
          .where('companyId', 'in', companies)
          .execute()
      : [];
    for (const { serviceUserId } of apiClients)
      await removeUserApiKeys(connection, String(serviceUserId), ['default']);
    const demoClients = companies.length
      ? await connection.query
          .selectFrom('supportApiClients')
          .select('id')
          .where('companyId', 'in', companies)
          .execute()
      : [];
    if (demoClients.length) {
      await connection.query
        .deleteFrom('supportWebhookDeliveries')
        .where(
          'clientId',
          'in',
          demoClients.map(({ id }) => String(id)),
        )
        .execute();
      await connection.query
        .deleteFrom('supportApiRefusals')
        .where(
          'clientId',
          'in',
          demoClients.map(({ id }) => String(id)),
        )
        .execute();
    }
    await deleteWhere(connection, 'supportApiClients', 'companyId', companies);
    await deleteWhere(connection, 'contacts', 'id', contacts);
    await deleteWhere(connection, 'companies', 'id', companies);

    // Catalog entries the dataset added, unless something real uses them now.
    for (const id of tracked.services) {
      const used =
        (await connection.query
          .selectFrom('companyServices')
          .select('id')
          .where('serviceId', '=', id)
          .executeTakeFirst()) ??
        (await connection.query
          .selectFrom('tickets')
          .select('id')
          .where('serviceId', '=', id)
          .executeTakeFirst());
      if (!used)
        await connection.query
          .deleteFrom('services')
          .where('id', '=', id)
          .execute();
    }
    for (const id of tracked.tags) {
      const used = await connection.query
        .selectFrom('ticketTags')
        .select('id')
        .where('tagId', '=', id)
        .executeTakeFirst();
      if (!used)
        await connection.query
          .deleteFrom('tags')
          .where('id', '=', id)
          .execute();
    }

    // The lifecycle's log of what is gone.
    for (const [lifecycle, ids] of [
      [TICKET_LIFECYCLE, tickets],
      [TASK_LIFECYCLE, tasks],
      [APPROVAL_LIFECYCLE, approvals],
    ] as const) {
      for (const part of chunks(ids)) {
        for (const table of ['lifecycleEffectRuns', 'lifecycleTransitions'])
          await connection.query
            .deleteFrom(table)
            .where('lifecycle', '=', lifecycle)
            .where('recordId', 'in', part)
            .execute();
        const keys = part.map((id) =>
          parameterIdentity(LIFECYCLE_PARAMETER_SCOPE, lifecycle, id),
        );
        await connection.query
          .deleteFrom('lifecycleParameterUsages')
          .where('recordKey', 'in', keys)
          .execute();
        await connection.query
          .deleteFrom('lifecycleParameterSnapshots')
          .where('id', 'in', keys)
          .execute();
      }
    }
  });
  await context.progress(80);

  // The document sources the import added: a sync running is stopped (it stops before its next page, its source no
  // longer marked as its own), then each is removed as the External documents page removes one.
  for (const sourceId of tracked.supportKnowledgeSources)
    try {
      await root.query
        .updateTable('supportKnowledgeSources')
        .set({
          status: 'idle',
          syncStartedAt: null,
          syncTotal: null,
          syncDone: null,
          updatedAt: new Date(),
        })
        .where('id', '=', sourceId)
        .execute();
      await removeSource(
        { database: context.database, knowledge: () => context.knowledge },
        { userId: context.actorId },
        sourceId,
      );
    } catch (error) {
      context.warn('A demo document source could not be removed.', {
        sourceId,
        error: error instanceof Error ? error.message : String(error),
      });
    }

  // The articles, archived as whoever removes the dataset, who may manage the knowledge base; a later import brings
  // them back. One already archived or gone is passed over.
  for (const docId of tracked.knowledgeDocs)
    try {
      await context.knowledge.docs.archive({ userId: context.actorId }, docId);
    } catch (error) {
      context.warn('A demo article could not be archived.', {
        docId,
        error: error instanceof Error ? error.message : String(error),
      });
    }

  // The demo accounts, and the portal accounts of contacts deleted with a demo company, are disabled: a customer
  // account without its contact would be a colleague account without roles.
  const disable = union(tracked.user, portalAccounts.filter(Boolean));
  for (const part of chunks(disable)) {
    const rows = await root.query
      .selectFrom('user')
      .select(['id', 'email', 'disabledAt'])
      .where('id', 'in', part)
      .execute();
    for (const row of rows) {
      const id = str(row.id);
      if (row.disabledAt || id === context.actorId) continue;
      const demo = isDemoEmail(str(row.email)) && tracked.user.includes(id);
      try {
        if (demo) await context.users.disable(id);
        else await context.accounts.disable(id);
      } catch (error) {
        context.warn('A demo account could not be disabled.', {
          userId: id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }
  // An administrator the import made a supervisor goes back to what they were; one who already was is not tracked.
  for (const id of tracked.supervisorRole) {
    try {
      const { roleScopes } = await context.users.get(id);
      await context.users.replaceRoleScope(
        id,
        'app',
        [roleScopes.app ?? []]
          .flat()
          .filter((role) => role !== SUPERVISOR_ROLE),
      );
    } catch (error) {
      context.warn('A demo supervisor role could not be taken back.', {
        userId: id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  await clearOrphanWeeks(root);
  await root.query.deleteFrom('supportDemoRecords').allowAllRows().execute();
  // With nothing left but what was here before, numbering carries on from that; with nothing at all, it starts at 1.
  await restartEmptyNumbering(root);
  await context.progress(100);
}

/**
 * Weeks summed up whose tickets and companies are all gone, left by a demo removed before removal took its weeks
 * with it: they would show themes of no tickets and companies that are not there. A week citing anything still here
 * stays.
 */
async function clearOrphanWeeks(root: DatabaseConnection): Promise<void> {
  const weeks = await root.query
    .selectFrom('supportInsights')
    .select(['id', 'runId', 'themes', 'spikes'])
    .execute();
  const cited = weeks.map((week) => ({
    week,
    tickets: (
      parseJson<readonly { ticketIds?: unknown }[]>(week.themes) ?? []
    ).flatMap((theme) =>
      Array.isArray(theme.ticketIds) ? theme.ticketIds.map(str) : [],
    ),
    companies: (
      parseJson<readonly { companyId?: unknown }[]>(week.spikes) ?? []
    ).map((spike) => str(spike.companyId)),
  }));
  const tickets = await idsWhere(
    root,
    'tickets',
    'id',
    cited.flatMap((one) => one.tickets),
  );
  const companies = await idsWhere(
    root,
    'companies',
    'id',
    cited.flatMap((one) => one.companies),
  );
  const orphans = cited
    .filter(
      (one) =>
        (one.tickets.length || one.companies.length) &&
        !one.tickets.some((id) => tickets.includes(id)) &&
        !one.companies.some((id) => companies.includes(id)),
    )
    .map((one) => one.week);
  await deleteWhere(
    root,
    'supportInsights',
    'id',
    orphans.map((week) => str(week.id)),
  );
  await deleteWhere(
    root,
    'supportAgentRuns',
    'id',
    orphans.map((week) => str(week.runId)).filter(Boolean),
  );
}

/**
 * The ticket push rules of the demo's connection, with what they sent: their records and the notification log's
 * dispatches, deliveries and attempts, which nothing else of the demo's removal reaches.
 */
async function removeDemoPushes(
  connection: DatabaseConnection,
  connectionId: string,
): Promise<void> {
  const rules = await connection.query
    .selectFrom(RULES_TABLE)
    .select('id')
    .where('connectionId', '=', connectionId)
    .execute();
  const sent: string[] = [];
  for (const part of chunks(rules.map((rule) => str(rule.id))))
    sent.push(
      ...(
        await connection.query
          .selectFrom(SENDS_TABLE)
          .select('notificationId')
          .where('ruleId', 'in', part)
          .where('notificationId', 'is not', null)
          .execute()
      ).map((row) => str(row.notificationId)),
    );
  for (const part of chunks(sent)) {
    const deliveries = (
      await connection.query
        .selectFrom('notificationDeliveries')
        .select('id')
        .where('notificationId', 'in', part)
        .execute()
    ).map((row) => str(row.id));
    for (const ids of chunks(deliveries))
      for (const table of [
        'notificationDeliveryAttempts',
        'notificationDeliveryRetryAudits',
      ])
        await connection.query
          .deleteFrom(table)
          .where('deliveryId', 'in', ids)
          .execute();
    await connection.query
      .deleteFrom('notificationDeliveries')
      .where('notificationId', 'in', part)
      .execute();
    await connection.query
      .deleteFrom('notificationDispatches')
      .where('id', 'in', part)
      .execute();
  }
  await removeRules(connection, { connectionId });
}
