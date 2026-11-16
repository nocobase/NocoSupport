import {
  defineDatabasePermission,
  recordAccess,
} from '@nocobase/app-plugin-authorization/server';
import {
  defineCompositeResource,
  defineRecordAccess,
} from '@nocobase/authorization/core';
import { APP_NS } from '@nocobase/i18n';

// What the customers feature lets people do, as business actions over its collections. Each data scope key is the
// collection it governs, so a decision's `conditions.database[collection]` is that collection's policy. These are
// declarations only: the support provider registers them, and permission-set seeds reference them.

const title = (key: string) => ({ key: `authz.${key}`, ns: APP_NS });

export const SUPPORT_PAGES = {
  companies: 'support.companies',
  contacts: 'support.contacts',
  tickets: 'support.tickets',
  myTickets: 'support.myTickets',
  tasks: 'support.tasks',
  approvals: 'support.approvals',
} as const;

/** The service catalog settings item. */
export const SERVICES_SETTINGS = 'support.services';
/** The tag dictionary settings item. */
export const TAGS_SETTINGS = 'support.tags';
/** The ticket sub-status dictionary settings item. */
/** The auto-assignment rules settings item: who gets a ticket created without an owner. */
export const ASSIGNMENT_RULES_SETTINGS = 'support.assignmentRules';
/** Attachments: the upload policy, the storage status and the file list (metadata only). */
export const FILES_SETTINGS = 'support.attachments';
/** Workflow management: the lifecycle definitions, their parameters and executions. */
export const WORKFLOWS_SETTINGS = 'support.workflows';
/** API access: the external systems that may call the API for a company, and their keys. */
export const API_CLIENTS_SETTINGS = 'support.apiClients';
/** The Feishu channel: the connection, and which group is which company. */
export const FEISHU_SETTINGS = 'support.feishu';
/**
 * The group chats of the group channels (Feishu groups, Slack, Discord and Teams channels), as daily work rather than
 * configuration: listing them, binding each to a company, removing them and retrying what failed. A channel's own
 * settings item still admits all of this; the connection itself stays with that item alone.
 */
export const IM_GROUPS_SETTINGS = 'support.imGroups';
/** The Slack channel: the connection, and which channel is which company. */
export const SLACK_SETTINGS = 'support.slack';
export const GITHUB_SETTINGS = 'support.github';
/** The Linear integration: the connection tasks follow Linear issues through. */
export const LINEAR_SETTINGS = 'support.linear';
/** The Jira integration: the connection tasks follow Jira issues through. */
export const JIRA_SETTINGS = 'support.jira';
/** The NocoBase Studio integration: the connection tasks follow Studio issues through. */
export const STUDIO_SETTINGS = 'support.studio';
/** The WhatsApp channel: the connection, and which customer is which contact. */
export const WHATSAPP_SETTINGS = 'support.whatsapp';
/** The Discord channel: the connection, and which channel is which company. */
export const DISCORD_SETTINGS = 'support.discord';
/** The Teams channel: the connection, and which channel is which company. */
export const TEAMS_SETTINGS = 'support.teams';
/** The WeChat channel: the connection, and which customer is which contact. */
export const WECHAT_SETTINGS = 'support.wechat';
/** The public web form: whether it is open, and which mailbox answers what it brings in. */
export const WEB_FORM_SETTINGS = 'support.webForm';
/** What the web form brought in, waiting for someone to make it a ticket or set it aside. */
export const FORM_REQUESTS_SETTINGS = 'support.formRequests';
/** The agents: whether they are on and with which model (`update`), and what they did (`read`). */
export const AGENT_SETTINGS = 'support.agent';
/** The public help center: whether it is open. */
export const HELP_CENTER_SETTINGS = 'support.helpCenter';
/** The demo dataset: its state (`read`), importing and removing it (`update`). */
export const DEMO_DATA_SETTINGS = 'support.demoData';

export const SUPPORT_COLLECTIONS = [
  'companies',
  'contacts',
  'companyServices',
  'services',
] as const;

const companyFields = [
  'id',
  'name',
  'shortName',
  'type',
  'industry',
  'country',
  'state',
  'city',
  'address',
  'website',
  'linkedin',
  'employees',
  'annualRevenue',
  'currency',
  'description',
  'ownerId',
  'status',
  'shareTickets',
  // The logo's file; set and removed by its own route (`PUT`/`DELETE /companies/:id/logo`), never by an edit.
  'logoFileId',
  'createdById',
  'createdAt',
  'updatedAt',
  'version',
] as const;
const companyEditable = [
  'name',
  'shortName',
  'type',
  'industry',
  'country',
  'state',
  'city',
  'address',
  'website',
  'linkedin',
  'employees',
  'annualRevenue',
  'currency',
  'description',
  'ownerId',
  'status',
  'shareTickets',
] as const;

const contactFields = [
  'id',
  'name',
  'companyId',
  'phone',
  'email',
  'jobTitle',
  'gender',
  'employed',
  'primary',
  'ownerId',
  'portalAccess',
  // The contact's customer portal account; written by the server only, never by an edit.
  'userId',
  'createdById',
  'createdAt',
  'updatedAt',
  'version',
] as const;
const contactEditable = [
  'name',
  'phone',
  'email',
  'jobTitle',
  'gender',
  'employed',
  'primary',
  'ownerId',
  'portalAccess',
] as const;

const companyServiceFields = [
  'id',
  'companyId',
  'serviceId',
  'startDate',
  'endDate',
  'createdById',
  'createdAt',
  'updatedAt',
  'version',
] as const;

// One collection's permission, starting from the fields it reads; actions add their writes to it.
const reading = (collection: string, fields: readonly string[]) =>
  defineDatabasePermission((p) =>
    p
      .collection(collection)
      .title(title(`collections.${collection}`))
      .read([...fields]),
  );

const companyRead = reading('companies', companyFields);
const companyName = reading('companies', ['id', 'name', 'shortName']);
// What adding a contact or a service checks about its company: that it exists, is active, and whom it belongs to.
const companyForChild = reading('companies', [
  'id',
  'name',
  'status',
  'ownerId',
  'logoFileId',
]);
const contactRead = reading('contacts', contactFields);
const companyServiceRead = reading('companyServices', companyServiceFields);
const serviceRead = reading('services', ['id', 'name', 'sort', 'enabled']);

const stamped = ['id', 'createdById', 'createdAt', 'updatedAt'] as const;

export const companiesResource = defineCompositeResource(
  'support.companies',
  (r) =>
    r
      .title(title('companies.title'))
      .action('view', (a) =>
        a.title(title('actions.view')).grant('companies', companyRead),
      )
      .action('create', (a) =>
        a
          .title(title('actions.create'))
          .grant(
            'companies',
            companyRead.create([...companyEditable, ...stamped]),
          ),
      )
      .action('edit', (a) =>
        a
          .title(title('actions.edit'))
          .grant(
            'companies',
            companyRead.update([...companyEditable, 'updatedAt']),
          ),
      )
      .action('delete', (a) =>
        a
          .title(title('actions.delete'))
          .grant('companies', companyRead.delete()),
      ),
);

export const contactsResource = defineCompositeResource(
  'support.contacts',
  (r) =>
    r
      .title(title('contacts.title'))
      .action('view', (a) =>
        a
          .title(title('actions.view'))
          .grant('contacts', contactRead)
          .grant('companies', companyName),
      )
      .action('create', (a) =>
        a
          .title(title('actions.create'))
          .grant(
            'contacts',
            contactRead.create([...contactEditable, 'companyId', ...stamped]),
          )
          .grant('companies', companyForChild),
      )
      .action('edit', (a) =>
        a
          .title(title('actions.edit'))
          .grant(
            'contacts',
            contactRead.update([...contactEditable, 'updatedAt']),
          )
          .grant('companies', companyName),
      )
      .action('delete', (a) =>
        a
          .title(title('actions.delete'))
          .grant('contacts', contactRead.delete()),
      ),
);

export const companyServicesResource = defineCompositeResource(
  'support.companyServices',
  (r) =>
    r
      .title(title('companyServices.title'))
      .action('view', (a) =>
        a
          .title(title('actions.view'))
          .grant('companyServices', companyServiceRead)
          .grant('companies', companyName)
          .grant('services', serviceRead),
      )
      .action('create', (a) =>
        a
          .title(title('actions.create'))
          .grant(
            'companyServices',
            companyServiceRead.create([
              'companyId',
              'serviceId',
              'startDate',
              'endDate',
              ...stamped,
            ]),
          )
          .grant('companies', companyForChild)
          .grant('services', serviceRead),
      )
      .action('edit', (a) =>
        a
          .title(title('actions.edit'))
          .grant(
            'companyServices',
            companyServiceRead.update([
              'serviceId',
              'startDate',
              'endDate',
              'updatedAt',
            ]),
          )
          .grant('services', serviceRead),
      )
      .action('delete', (a) =>
        a
          .title(title('actions.delete'))
          .grant('companyServices', companyServiceRead.delete())
          .grant('services', serviceRead),
      ),
);

// Tickets. One composite with four business actions over the `tickets` collection, whose data scope decides which
// tickets an action reaches. The rows that belong to a ticket — its timeline, tags and participants — are read and
// written by the routes once the ticket itself is authorized, the way a child follows its parent.

export const TICKETS_RESOURCE = 'support.tickets';

const ticketFields = [
  'id',
  'number',
  'title',
  'description',
  'companyId',
  'contactId',
  'serviceId',
  'source',
  'impact',
  'externalId',
  'priority',
  'problemType',
  'ownerId',
  'createdById',
  'status',
  'statusChangedAt',
  'lifecycleVersion',
  'substatusId',
  'pausedUntil',
  'pausedAt',
  'slaPolicy',
  'firstResponseDueAt',
  'firstRespondedAt',
  'nextResponseStartedAt',
  'nextResponseDueAt',
  'resolutionDueAt',
  'completedAt',
  'pausedMinutes',
  'slaWarnAt',
  'slaDueAt',
  'slaBreached',
  'customerLanguage',
  'customerLanguageSource',
  'createdAt',
  'updatedAt',
] as const;

/** What handling a ticket changes on its row: its properties, the SLA they drive, and the edit version. */
const ticketHandled = [
  'title',
  'description',
  'priority',
  'problemType',
  'serviceId',
  'slaPolicy',
  'firstResponseDueAt',
  'firstRespondedAt',
  'nextResponseStartedAt',
  'nextResponseDueAt',
  'resolutionDueAt',
  'slaWarnAt',
  'slaDueAt',
  'slaBreached',
  'lifecycleVersion',
  'updatedAt',
] as const;

/**
 * Tickets the person owns or takes part in: what an agent handles. The declaration selects nothing; the support
 * provider registers it with the resolver that looks the person's participations up.
 */
export const ticketsInvolved = defineRecordAccess(
  'support.ticketsInvolved',
  (access) =>
    access
      .title(title('recordAccess.ticketsInvolved'))
      .collections('tickets')
      .resolver(() => false),
);

const ticketCreated = ticketFields.filter(
  (field) =>
    field !== 'status' &&
    field !== 'statusChangedAt' &&
    field !== 'lifecycleVersion' &&
    field !== 'problemType',
);

const ticketRead = defineDatabasePermission((p) =>
  p
    .collection('tickets')
    .title(title('collections.tickets'))
    .read((read) =>
      read
        .fields(...ticketFields)
        .relation('tagLinks', (link) => link.fields('id', 'ticketId', 'tagId'))
        .relation('participantLinks', (link) =>
          link.fields('id', 'ticketId', 'userId'),
        ),
    ),
);

export const ticketsResource = defineCompositeResource(TICKETS_RESOURCE, (r) =>
  r
    .title(title('tickets.title'))
    .action('view', (a) =>
      a.title(title('actions.view')).grant('tickets', ticketRead),
    )
    .action('create', (a) =>
      a
        .title(title('actions.create'))
        .grant('tickets', ticketRead.create([...ticketCreated])),
    )
    .action('handle', (a) =>
      a.title(title('actions.handle')).grant(
        'tickets',
        ticketRead
          .update([...ticketHandled])
          .options(ticketsInvolved.reference(), recordAccess.allRecords)
          .default(ticketsInvolved.reference()),
      ),
    )
    .action('assign', (a) =>
      a
        .title(title('actions.assign'))
        .grant(
          'tickets',
          ticketRead.update(['ownerId', 'lifecycleVersion', 'updatedAt']),
        ),
    )
    .action('delete', (a) =>
      a.title(title('actions.delete')).grant('tickets', ticketRead.delete()),
    ),
);

// Tasks. One composite over the `tasks` collection: everyone who works with tickets sees every task; handling a task
// — editing it, changing its owner, its status, its notes and its links — reaches the tasks the person owns or
// created, or every task; deleting is separate. A task's timeline and links follow the task, as a ticket's do.

export const TASKS_RESOURCE = 'support.tasks';

const taskFields = [
  'id',
  'number',
  'title',
  'description',
  'ownerId',
  'dueAt',
  'status',
  'statusChangedAt',
  'lifecycleVersion',
  'completedAt',
  'createdById',
  'createdAt',
  'updatedAt',
  'source',
  'externalPlatform',
  'externalKey',
  'externalUrl',
  'syncStatus',
  'syncError',
  'syncedAt',
  'externalUpdatedAt',
  'externalAssignee',
] as const;

/**
 * Tasks the person owns or created. The declaration selects nothing; the support provider registers it with its
 * resolver.
 */
export const tasksInvolved = defineRecordAccess(
  'support.tasksInvolved',
  (access) =>
    access
      .title(title('recordAccess.tasksInvolved'))
      .collections('tasks')
      .resolver(() => false),
);

const taskRead = defineDatabasePermission((p) =>
  p
    .collection('tasks')
    .title(title('collections.tasks'))
    .read((read) =>
      read
        .fields(...taskFields)
        .relation('ticketLinks', (link) =>
          link
            .fields('id', 'ticketId', 'taskId')
            .relation('ticket', (ticket) =>
              ticket.fields('id', 'companyId', 'contactId'),
            ),
        ),
    ),
);

export const tasksResource = defineCompositeResource(TASKS_RESOURCE, (r) =>
  r
    .title(title('tasks.title'))
    .action('view', (a) =>
      a.title(title('actions.view')).grant('tasks', taskRead),
    )
    .action('create', (a) =>
      a
        .title(title('actions.create'))
        .grant(
          'tasks',
          taskRead.create(
            taskFields.filter(
              (field) =>
                field !== 'status' &&
                field !== 'statusChangedAt' &&
                field !== 'lifecycleVersion',
            ),
          ),
        ),
    )
    .action('handle', (a) =>
      a
        .title(title('actions.handle'))
        .grant(
          'tasks',
          taskRead
            .update([
              'title',
              'description',
              'ownerId',
              'dueAt',
              'lifecycleVersion',
              'updatedAt',
            ])
            .options(tasksInvolved.reference(), recordAccess.allRecords)
            .default(tasksInvolved.reference()),
        ),
    )
    .action('delete', (a) =>
      a.title(title('actions.delete')).grant('tasks', taskRead.delete()),
    ),
);

// Approvals. Everyone who works with tickets sees every approval and may start one; deciding reaches the approvals
// assigned to the person; deleting a draft reaches one's own drafts, or every draft. Editing, submitting and
// withdrawing a draft are the applicant's, which the lifecycle's guards decide under `create`.

export const APPROVALS_RESOURCE = 'support.approvals';

const approvalFields = [
  'id',
  'number',
  'itemId',
  'ticketId',
  'amount',
  'description',
  'applicantId',
  'approverId',
  'approverSource',
  'ruleId',
  'status',
  'statusChangedAt',
  'lifecycleVersion',
  'submittedAt',
  'decidedAt',
  'decisionComment',
  'createdById',
  'createdAt',
  'updatedAt',
] as const;

/** Approvals assigned to the person for a decision. Registered with its resolver by the support provider. */
export const approvalsAssigned = defineRecordAccess(
  'support.approvalsAssigned',
  (access) =>
    access
      .title(title('recordAccess.approvalsAssigned'))
      .collections('approvals')
      .resolver(() => false),
);

/** Approvals the person applied for. Registered with its resolver by the support provider. */
export const approvalsApplied = defineRecordAccess(
  'support.approvalsApplied',
  (access) =>
    access
      .title(title('recordAccess.approvalsApplied'))
      .collections('approvals')
      .resolver(() => false),
);

const approvalRead = defineDatabasePermission((p) =>
  p
    .collection('approvals')
    .title(title('collections.approvals'))
    .read((read) =>
      read
        .fields(...approvalFields)
        .relation('ticket', (ticket) => ticket.fields('id', 'number', 'title')),
    ),
);

export const approvalsResource = defineCompositeResource(
  APPROVALS_RESOURCE,
  (r) =>
    r
      .title(title('approvals.title'))
      .action('view', (a) =>
        a.title(title('actions.view')).grant('approvals', approvalRead),
      )
      .action('create', (a) =>
        a
          .title(title('actions.create'))
          .grant(
            'approvals',
            approvalRead.create(
              approvalFields.filter(
                (field) =>
                  field !== 'status' &&
                  field !== 'statusChangedAt' &&
                  field !== 'lifecycleVersion',
              ),
            ),
          ),
      )
      .action('decide', (a) =>
        a
          .title(title('actions.decide'))
          .grant(
            'approvals',
            approvalRead
              .update(['decidedAt', 'decisionComment', 'updatedAt'])
              .options(approvalsAssigned.reference(), recordAccess.allRecords)
              .default(approvalsAssigned.reference()),
          ),
      )
      .action('delete', (a) =>
        a
          .title(title('actions.delete'))
          .grant(
            'approvals',
            approvalRead
              .delete()
              .options(approvalsApplied.reference(), recordAccess.allRecords)
              .default(approvalsApplied.reference()),
          ),
      ),
);

export const supportTitle = title;
