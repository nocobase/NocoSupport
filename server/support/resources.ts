import {
  defineRecordAccess,
  type ResourceDefinition,
  type ResourceScope,
} from '@nocobase/authorization/core';
import type { RepositoryPolicy } from '@nocobase/db';
import { APP_NS } from '@nocobase/i18n';

// What the support features let people do, as business actions over their collections. Each scope slot is named after
// the collection it governs, so `policies[collection]` is that collection's policy. These are declarations only: the
// support provider registers them.
//
// An action has one binding per slot. A write binding lists the fields it writes; what a row it reaches shows when it
// is read is `READ_BACK` below, which `authorizeAction` (`server/routes/support/shared.ts`) adds to the policy.

export const supportTitle = (key: string) => ({
  key: `authz.${key}`,
  ns: APP_NS,
});

/** The service catalog settings item. */
export const SERVICES_SETTINGS = 'support.services';
/** The tag dictionary settings item. */
export const TAGS_SETTINGS = 'support.tags';
/** The ticket sub-status dictionary settings item. */
/** The auto-assignment rules settings item: who gets a ticket created without an owner. */
export const ASSIGNMENT_RULES_SETTINGS = 'support.assignmentRules';
/** Channel notifications: which team chat channels new tickets are posted to (`read` lists, `update` changes and tests). */
export const CHANNEL_NOTIFICATIONS_SETTINGS = 'support.channelNotifications';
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
  // Computed by the server on writes and excluded from contact reads.
  'phoneDigits',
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

// Each action's title and description, which the role editor shows.
const describe = (object: string, action: string) => ({
  title: supportTitle(`actions.${action}`),
  description: supportTitle(`descriptions.${object}.${action}`),
});
const reads = (
  slot: string,
  fields: readonly string[],
  relations?: ResourceScope['relations'],
): ResourceScope => ({
  slot,
  on: 'read',
  fields,
  ...(relations ? { relations } : {}),
});

const companyName = reads('companies', ['id', 'name', 'shortName']);
// What adding a contact or a service checks about its company: that it exists, is active, and whom it belongs to. Its
// picker searches the short name too, and a filter needs its field readable, by an administrator as well.
const companyForChild = reads('companies', [
  'id',
  'name',
  'shortName',
  'status',
  'ownerId',
  'logoFileId',
]);
const serviceRead = reads('services', ['id', 'name', 'sort', 'enabled']);

const stamped = ['id', 'createdById', 'createdAt', 'updatedAt'] as const;

// The pages each object is used on, its own first: the role editor shows the object on them.
const TICKET_PAGES = ['support.myTickets', 'support.tickets'] as const;

export const companiesResource: ResourceDefinition = {
  id: 'support.companies',
  title: supportTitle('companies.title'),
  usedOn: ['support.companies', ...TICKET_PAGES, 'support.contacts'],
  collections: { companies: 'companies' },
  objectSlot: 'companies',
  actions: {
    view: {
      ...describe('companies', 'view'),
      scopes: [reads('companies', companyFields)],
    },
    create: {
      ...describe('companies', 'create'),
      scopes: [
        {
          slot: 'companies',
          on: 'create',
          fields: [...companyEditable, ...stamped],
        },
      ],
    },
    edit: {
      ...describe('companies', 'edit'),
      scopes: [
        {
          slot: 'companies',
          on: 'update',
          fields: [...companyEditable, 'updatedAt'],
        },
      ],
    },
    delete: {
      ...describe('companies', 'delete'),
      scopes: [{ slot: 'companies', on: 'delete' }],
    },
  },
};

export const contactsResource: ResourceDefinition = {
  id: 'support.contacts',
  title: supportTitle('contacts.title'),
  usedOn: ['support.contacts', ...TICKET_PAGES, 'support.companies'],
  collections: { contacts: 'contacts', companies: 'companies' },
  objectSlot: 'contacts',
  actions: {
    view: {
      ...describe('contacts', 'view'),
      scopes: [reads('contacts', contactFields), companyName],
    },
    // Create keeps its Companies scope: which existing companies a contact may be added to.
    create: {
      ...describe('contacts', 'create'),
      scopes: [
        {
          slot: 'contacts',
          on: 'create',
          fields: [...contactEditable, 'companyId', ...stamped],
        },
        companyForChild,
      ],
    },
    edit: {
      ...describe('contacts', 'edit'),
      scopes: [
        {
          slot: 'contacts',
          on: 'update',
          fields: [...contactEditable, 'updatedAt'],
        },
        companyName,
      ],
    },
    delete: {
      ...describe('contacts', 'delete'),
      scopes: [{ slot: 'contacts', on: 'delete' }],
    },
  },
};

export const companyServicesResource: ResourceDefinition = {
  id: 'support.companyServices',
  title: supportTitle('companyServices.title'),
  usedOn: ['support.companies'],
  collections: {
    companyServices: 'companyServices',
    companies: 'companies',
    services: 'services',
  },
  objectSlot: 'companyServices',
  actions: {
    view: {
      ...describe('companyServices', 'view'),
      scopes: [
        reads('companyServices', companyServiceFields),
        companyName,
        serviceRead,
      ],
    },
    create: {
      ...describe('companyServices', 'create'),
      scopes: [
        {
          slot: 'companyServices',
          on: 'create',
          fields: [
            'companyId',
            'serviceId',
            'startDate',
            'endDate',
            ...stamped,
          ],
        },
        companyForChild,
        serviceRead,
      ],
    },
    edit: {
      ...describe('companyServices', 'edit'),
      scopes: [
        {
          slot: 'companyServices',
          on: 'update',
          fields: ['serviceId', 'startDate', 'endDate', 'updatedAt'],
        },
        serviceRead,
      ],
    },
    delete: {
      ...describe('companyServices', 'delete'),
      scopes: [{ slot: 'companyServices', on: 'delete' }, serviceRead],
    },
  },
};

// Tickets. One object with five business actions over the `tickets` collection, whose data scope decides which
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
  // Set by a merge alone. Every route that refuses to change a merged ticket reads it from the row.
  'mergedIntoId',
  'createdAt',
  'updatedAt',
] as const;

/** What handling a ticket changes on its row: its properties, the SLA they drive, and the edit version. */
const ticketHandled = [
  'title',
  'description',
  'priority',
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
      .title(supportTitle('recordAccess.ticketsInvolved'))
      .personal()
      .collections('tickets')
      .resolver(() => false),
);

const ticketCreated = ticketFields.filter(
  (field) =>
    field !== 'status' &&
    field !== 'statusChangedAt' &&
    field !== 'lifecycleVersion' &&
    field !== 'mergedIntoId',
);

const ticketRelations = {
  tagLinks: { fields: ['id', 'ticketId', 'tagId'] },
  participantLinks: { fields: ['id', 'ticketId', 'userId'] },
} as const;

export const ticketsResource: ResourceDefinition = {
  id: TICKETS_RESOURCE,
  title: supportTitle('tickets.title'),
  usedOn: [
    ...TICKET_PAGES,
    'support.tasks',
    'support.approvals',
    'support.companies',
    'support.contacts',
  ],
  collections: { tickets: 'tickets' },
  objectSlot: 'tickets',
  actions: {
    view: {
      ...describe('tickets', 'view'),
      scopes: [reads('tickets', ticketFields, ticketRelations)],
    },
    create: {
      ...describe('tickets', 'create'),
      scopes: [{ slot: 'tickets', on: 'create', fields: ticketCreated }],
    },
    handle: {
      ...describe('tickets', 'handle'),
      scopes: [{ slot: 'tickets', on: 'update', fields: ticketHandled }],
    },
    assign: {
      ...describe('tickets', 'assign'),
      scopes: [
        {
          slot: 'tickets',
          on: 'update',
          fields: ['ownerId', 'lifecycleVersion', 'updatedAt'],
        },
      ],
    },
    delete: {
      ...describe('tickets', 'delete'),
      scopes: [{ slot: 'tickets', on: 'delete' }],
    },
  },
};

// Tasks. One object over the `tasks` collection: everyone who works with tickets sees every task; handling a task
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
] as const;

/**
 * Tasks the person owns or created. The declaration selects nothing; the support provider registers it with its
 * resolver.
 */
export const tasksInvolved = defineRecordAccess(
  'support.tasksInvolved',
  (access) =>
    access
      .title(supportTitle('recordAccess.tasksInvolved'))
      .personal()
      .collections('tasks')
      .resolver(() => false),
);

const taskRelations = {
  ticketLinks: {
    fields: ['id', 'ticketId', 'taskId'],
    relations: { ticket: { fields: ['id', 'companyId', 'contactId'] } },
  },
} as const;

export const tasksResource: ResourceDefinition = {
  id: TASKS_RESOURCE,
  title: supportTitle('tasks.title'),
  usedOn: ['support.tasks', ...TICKET_PAGES],
  collections: { tasks: 'tasks' },
  objectSlot: 'tasks',
  actions: {
    view: {
      ...describe('tasks', 'view'),
      scopes: [reads('tasks', taskFields, taskRelations)],
    },
    create: {
      ...describe('tasks', 'create'),
      scopes: [
        {
          slot: 'tasks',
          on: 'create',
          fields: taskFields.filter(
            (field) =>
              field !== 'status' &&
              field !== 'statusChangedAt' &&
              field !== 'lifecycleVersion',
          ),
        },
      ],
    },
    handle: {
      ...describe('tasks', 'handle'),
      scopes: [
        {
          slot: 'tasks',
          on: 'update',
          fields: [
            'title',
            'description',
            'ownerId',
            'dueAt',
            'lifecycleVersion',
            'updatedAt',
          ],
        },
      ],
    },
    delete: {
      ...describe('tasks', 'delete'),
      scopes: [{ slot: 'tasks', on: 'delete' }],
    },
  },
};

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
      .title(supportTitle('recordAccess.approvalsAssigned'))
      .personal()
      .collections('approvals')
      .resolver(() => false),
);

/** Approvals the person applied for. Registered with its resolver by the support provider. */
export const approvalsApplied = defineRecordAccess(
  'support.approvalsApplied',
  (access) =>
    access
      .title(supportTitle('recordAccess.approvalsApplied'))
      .personal()
      .collections('approvals')
      .resolver(() => false),
);

const approvalRelations = {
  ticket: { fields: ['id', 'number', 'title'] },
} as const;

export const approvalsResource: ResourceDefinition = {
  id: APPROVALS_RESOURCE,
  title: supportTitle('approvals.title'),
  usedOn: ['support.approvals', ...TICKET_PAGES],
  collections: { approvals: 'approvals' },
  objectSlot: 'approvals',
  actions: {
    view: {
      ...describe('approvals', 'view'),
      scopes: [reads('approvals', approvalFields, approvalRelations)],
    },
    create: {
      ...describe('approvals', 'create'),
      scopes: [
        {
          slot: 'approvals',
          on: 'create',
          fields: approvalFields.filter(
            (field) =>
              field !== 'status' &&
              field !== 'statusChangedAt' &&
              field !== 'lifecycleVersion',
          ),
        },
      ],
    },
    decide: {
      ...describe('approvals', 'decide'),
      scopes: [
        {
          slot: 'approvals',
          on: 'update',
          fields: ['decidedAt', 'decisionComment', 'updatedAt'],
        },
      ],
    },
    delete: {
      ...describe('approvals', 'delete'),
      scopes: [{ slot: 'approvals', on: 'delete' }],
    },
  },
};

interface ReadRelation {
  readonly fields: readonly string[];
  readonly relations?: Readonly<Record<string, ReadRelation>>;
}
/** A declaration's relations as a policy reads them: every related row of a row in scope. */
function readable(
  relations: Readonly<Record<string, ReadRelation>>,
): Exclude<ReadRule['relations'], false | undefined> {
  return Object.fromEntries(
    Object.entries(relations).map(([name, relation]) => [
      name,
      {
        scope: true as const,
        fields: relation.fields,
        ...(relation.relations
          ? { relations: readable(relation.relations) }
          : {}),
      },
    ]),
  );
}
type ReadRule = Exclude<NonNullable<RepositoryPolicy['read']>, boolean>;

/**
 * What a row shows to whoever may write it: the same fields and relations its View shows. The row scope comes from the
 * write's own decision, never from here.
 */
export const READ_BACK: Readonly<
  Record<string, Pick<ReadRule, 'fields' | 'relations'>>
> = {
  companies: { fields: companyFields },
  contacts: { fields: contactFields },
  companyServices: { fields: companyServiceFields },
  tickets: { fields: ticketFields, relations: readable(ticketRelations) },
  tasks: { fields: taskFields, relations: readable(taskRelations) },
  approvals: {
    fields: approvalFields,
    relations: readable(approvalRelations),
  },
};
