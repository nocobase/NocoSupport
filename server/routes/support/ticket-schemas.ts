import { z } from 'zod';

import {
  ACTOR_TYPES,
  DEFAULT_PRIORITY,
  ENTRY_TYPES,
  PRIORITIES,
  SERVICE_TERM_STATUSES,
  TAG_COLORS,
  TAG_NAME_MAX,
  TICKET_IMPACTS,
  TICKET_SOURCES,
  TICKET_STATES,
  TICKET_TITLE_WIDTH,
} from '../../support/values.js';
import { CompanyLogo } from './schemas.js';
import {
  NameWithin,
  CountOnly,
  Page,
  PageSize,
  RequestText,
  Search,
  Version,
} from './shared.js';

// Request and response schemas of the tickets feature's endpoints.

const Id = z.string().min(1).max(64);
const Name = (max: number) => z.string().trim().min(1).max(max);
const LongText = z.string().max(30000);
const Named = z.object({ id: z.string(), name: z.string() });
const CompanyRef = Named.extend({
  shortName: z.string().nullable().meta({
    description: 'What the team calls the company; null shows the name.',
  }),
  logo: CompanyLogo.nullable().meta({
    description: 'The company logo, or null when it has none.',
  }),
});
const Instant = z.iso.datetime();

/** A file attached to something, as every response lists it; download it from `contentUrl` (an attachment). */
export const SupportFile = z
  .object({
    id: z.string(),
    filename: z.string(),
    ext: z.string(),
    mimeType: z.string(),
    size: z.number().int(),
    createdAt: Instant,
    updatedAt: Instant,
    contentUrl: z.string().meta({
      description:
        'The bytes, with the application base path; served as an attachment (`nosniff`, sandboxed) to who may see the record.',
    }),
  })
  .meta({ ref: 'SupportFile' });

/** Uploads to attach on save: the caller's own, not yet attached (`POST /api/supportFiles/uploadOne`). */
export const FileIds = z.array(Id).max(50).optional().meta({
  description:
    'Ids of the caller’s own unattached uploads to attach; `FILE_NOT_ATTACHABLE` or `TOO_MANY_ATTACHMENTS` otherwise, and nothing is saved.',
});

export const TicketState = z.enum(TICKET_STATES);
export const Priority = z.enum(PRIORITIES);
// A preset (a theme colour that follows light and dark) or a colour of one's own as `#rrggbb`, kept lower-case.
export const TagColor = z.union([
  z.enum(TAG_COLORS),
  z
    .string()
    .regex(/^#[0-9a-f]{6}$/iu, 'Enter a preset colour or #rrggbb.')
    .transform((value) => value.toLowerCase() as `#${string}`),
]);
export const TicketSource = z.enum(TICKET_SOURCES);
export const EntryType = z.enum(ENTRY_TYPES);

// Tags

export const TagParams = z.object({ tagId: Id });

export const Tag = z
  .object({
    id: z.string(),
    name: z.string(),
    color: TagColor,
    description: z.string().nullable(),
    sort: z.number().int(),
    enabled: z.boolean(),
    ticketCount: z.number().int(),
    updatedAt: Instant,
    version: z.number().int(),
  })
  .meta({ ref: 'SupportTag' });

const TagName = NameWithin(TAG_NAME_MAX);

export const CreateTagInput = z.strictObject({
  name: TagName,
  color: TagColor.default('gray'),
  description: z.string().trim().max(255).nullable().optional(),
  sort: z.number().int().min(-100000).max(100000).default(0),
  enabled: z.boolean().default(true),
});

export const UpdateTagInput = z.strictObject({
  version: Version,
  name: TagName.optional(),
  color: TagColor.optional(),
  description: z.string().trim().max(255).nullable().optional(),
  sort: z.number().int().min(-100000).max(100000).optional(),
  enabled: z.boolean().optional(),
});

export const ReorderTagsInput = z.strictObject({
  order: z
    .array(z.strictObject({ id: z.string().min(1).max(64), version: Version }))
    .min(1)
    .max(1000),
});

export const Substatus = z
  .object({
    id: z.string(),
    status: TicketState,
    key: z.string(),
    name: z.string().nullable().meta({
      description:
        'Null for a built-in shown with the translated label of its `key`.',
    }),
    builtIn: z.boolean(),
    isDefault: z.boolean(),
    needsPausedUntil: z.boolean().meta({
      description:
        'A ticket in it waits until `pausedUntil` and wakes then (`scheduled`); it cannot be the default.',
    }),
    sort: z.number().int(),
    enabled: z.boolean(),
    ticketCount: z.number().int(),
    updatedAt: Instant,
    version: z.number().int(),
  })
  .meta({ ref: 'SupportTicketSubstatus' });

export const SubstatusRef = z
  .object({
    id: z.string(),
    key: z.string(),
    name: z.string().nullable(),
    status: TicketState,
    needsPausedUntil: z.boolean(),
  })
  .meta({ ref: 'SupportTicketSubstatusRef' });

export const TagRef = z
  .object({ id: z.string(), name: z.string(), color: TagColor })
  .meta({ ref: 'SupportTagRef' });

export const TicketOptions = z.object({
  tags: TagRef.extend({ description: z.string().nullable() }).array(),
  substatuses: z.object({
    open: SubstatusRef.extend({ isDefault: z.boolean() }).array(),
    paused: SubstatusRef.extend({ isDefault: z.boolean() }).array(),
    done: SubstatusRef.extend({ isDefault: z.boolean() }).array(),
  }),
});

export const OptionsQuery = z.object({
  q: Search,
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const CompanyOptionsQuery = OptionsQuery.extend({
  includeInactive: z.enum(['true', 'false']).optional(),
});

export const ContactOptionsQuery = OptionsQuery.extend({ companyId: Id });

export const CompanyOption = CompanyRef.extend({
  status: z.enum(['active', 'inactive']),
});
export const ContactOption = Named.extend({
  email: z.string().nullable(),
  phone: z.string().nullable(),
  jobTitle: z.string().nullable().optional(),
});
export const ServiceFilterOption = Named.extend({
  enabled: z.boolean(),
  isDefault: z.boolean(),
});

// SLA

const TimerState = z.enum([
  'none',
  'paused',
  'met',
  'breached',
  'warning',
  'ok',
]);
const SlaStatus = z.enum(['none', 'ok', 'warning', 'breached']);
const Timer = z.object({
  state: TimerState,
  target: z.number().int().nullable().meta({ description: 'Minutes.' }),
  dueAt: Instant.nullable(),
  at: Instant.nullable().meta({
    description: 'When the timer was met or settled.',
  }),
  remainingMinutes: z.number().int().nullable().meta({
    description:
      'Business minutes left, negative once overdue; frozen while paused.',
  }),
  warnMinutes: z.number().nullable().optional().meta({
    description:
      'While the timer runs: how few minutes left make it `warning`; null when it never warns.',
  }),
  rounds: z
    .object({ total: z.number().int(), late: z.number().int() })
    .optional()
    .meta({
      description:
        'The next response alone, which comes round many times: how many rounds have ended and how many of those were late. With none running, `state` is their outcome and `at` when the last one ended.',
    }),
});
export const Sla = z
  .object({
    status: SlaStatus,
    dueAt: Instant.nullable(),
    hours: z
      .object({
        mode: z.enum(['always', 'custom']),
        workDays: z.array(z.number().int()).nullable(),
        dayStart: z.string().nullable(),
        dayEnd: z.string().nullable(),
        timezone: z.string().nullable(),
      })
      .nullable(),
    pausedMinutes: z.number().int(),
    timers: z.object({
      firstResponse: Timer,
      nextResponse: Timer,
      resolution: Timer,
    }),
  })
  .meta({ ref: 'SupportTicketSla' });

// Tickets

export const TicketParams = z.object({ ticketId: Id });

const DateOrInstant = z.union([z.iso.date(), z.iso.datetime({ offset: true })]);

/** A support mailbox tickets go through, under Email in the ticket list's filter. */
export const MailboxOption = z
  .object({
    id: z.string(),
    address: z.string(),
    displayName: z.string(),
  })
  .meta({ ref: 'TicketMailboxOption' });

/** A chat group tickets came from, under its channel in the ticket list's filter. */
export const ImGroupOption = z
  .object({
    id: z.string(),
    provider: z.string(),
    name: z.string().nullable(),
  })
  .meta({ ref: 'TicketImGroupOption' });

export const ListTicketsQuery = z.object({
  view: z
    .enum(['all', 'mine', 'unassigned', 'awaitingReply', 'warning', 'breached'])
    .default('all'),
  status: z.enum([...TICKET_STATES, 'unfinished']).optional(),
  substatusId: Id.optional(),
  priority: Priority.optional(),
  ownerId: Id.optional().meta({
    description: '`none` for unassigned. Ignored with `view=unassigned`.',
  }),
  companyId: Id.optional(),
  contactId: Id.optional(),
  serviceId: Id.optional(),
  tagId: Id.optional(),
  source: TicketSource.optional(),
  mailboxId: Id.optional().meta({
    description: 'Tickets whose mail goes through one support mailbox.',
  }),
  imGroupId: Id.optional().meta({
    description:
      'Tickets opened from one chat group, as a group channel lists it; none for a group not known.',
  }),
  createdFrom: DateOrInstant.optional().meta({
    description:
      'Inclusive. A calendar date is read in `timezone` (the server zone without it).',
  }),
  createdTo: DateOrInstant.optional().meta({
    description: 'Inclusive: a calendar date includes that whole day.',
  }),
  timezone: z.string().max(64).optional(),
  mine: z.enum(['true', 'false']).optional().meta({
    description:
      'With another view: only the tickets of it the caller owns or takes part in, as `view=mine` lists.',
  }),
  role: z.enum(['owner', 'participant']).optional().meta({
    description:
      'Only the tickets the caller owns, or only those the caller takes part in.',
  }),
  includeDone: z.enum(['true', 'false']).optional().meta({
    description:
      'With `view=mine`: also list done tickets (last). They are left out by default unless `status` is given.',
  }),
  q: Search.meta({
    description:
      'Part of a number, with or without `#`, or words of the title.',
  }),
  page: Page,
  pageSize: PageSize,
  countOnly: CountOnly,
  sort: z
    .enum([
      'number',
      'status',
      'priority',
      'slaDueAt',
      'createdAt',
      'updatedAt',
      'attention',
    ])
    .default('updatedAt')
    .meta({
      description:
        'The title, company, contact, owner and tags do not sort: Chinese text does not order by pinyin in the database, and the names live in other tables.',
    }),
  order: z.enum(['asc', 'desc']).default('desc').meta({
    description:
      '`status` `asc` is pending, paused, then done, and `priority` `desc` is urgent first, each latest update first within; `slaDueAt` lists tickets without a due time last; `attention` ignores it.',
  }),
});

export const TicketSummary = z
  .object({
    id: z.string(),
    number: z.number().int(),
    title: z.string(),
    status: TicketState,
    substatus: SubstatusRef.nullable(),
    priority: Priority,
    source: TicketSource,
    company: CompanyRef.nullable(),
    contact: Named.nullable(),
    serviceId: z.string(),
    ownerId: z.string().nullable(),
    owner: Named.nullable(),
    participantIds: z.array(z.string()),
    tags: TagRef.array(),
    awaitingReply: z.boolean().meta({
      description:
        'Unfinished, and the customer is waiting for a first or next reply, whether or not an SLA times it.',
    }),
    hasOpenWork: z.boolean().meta({
      description: 'Unfinished, with a linked task or approval still open.',
    }),
    channelPlace: z.string().nullable().meta({
      description:
        'Where in its channel it came from: the chat group, or the support mailbox a ticket by mail or web form goes through; null when neither is known.',
    }),
    sla: z.object({
      status: SlaStatus,
      dueAt: Instant.nullable(),
      warnAt: Instant.nullable().meta({
        description: 'When the first warning of a running timer starts.',
      }),
      kind: z
        .enum(['firstResponse', 'nextResponse', 'resolution'])
        .nullable()
        .meta({ description: 'Which timer `dueAt` is.' }),
      remainingMinutes: z.number().int().nullable().meta({
        description:
          'Business minutes until `dueAt`, negative once overdue, for telling whether the wall clock can count it down.',
      }),
    }),
    createdAt: Instant,
    updatedAt: Instant,
  })
  .meta({ ref: 'SupportTicketSummary' });

const Blocker = z.object({
  source: z.enum(['state', 'guard', 'manual']),
  kind: z.enum(['permission', 'precondition']),
  code: z.string(),
  message: z.string(),
});
export const AvailableTransition = z.object({
  name: z.string(),
  title: z.string(),
  to: z.array(z.string()),
  allowed: z.boolean(),
  blockers: Blocker.array(),
});

export const TicketDetail = TicketSummary.extend({
  description: z.string().nullable(),
  contact: Named.extend({
    email: z.string().nullable(),
    phone: z.string().nullable(),
    employed: z.boolean(),
  }).nullable(),
  company: Named.extend({
    shortName: z.string().nullable(),
    logo: CompanyLogo.nullable(),
    status: z.enum(['active', 'inactive']),
  }).nullable(),
  service: z
    .object({
      id: z.string(),
      name: z.string(),
      isDefault: z.boolean().meta({
        description:
          'The catalog default, used because the company holds no active service of its own.',
      }),
      companyServiceId: z.string().nullable(),
      startDate: z.iso.date().nullable(),
      endDate: z.iso.date().nullable(),
      termStatus: z.enum(SERVICE_TERM_STATUSES).nullable(),
    })
    .nullable(),
  impact: z.enum(TICKET_IMPACTS).nullable().meta({
    description:
      'How far the problem reaches, as the customer said submitting it in the portal; null when they did not say.',
  }),
  participants: Named.array(),
  createdBy: Named.nullable(),
  pausedUntil: Instant.nullable(),
  completedAt: Instant.nullable(),
  reopenUntil: Instant.nullable().meta({
    description: 'The last moment a done ticket can be reopened.',
  }),
  statusChangedAt: Instant,
  sla: Sla,
  version: z.number().int().meta({
    description:
      'The lifecycle version: send it as `version` to PATCH and as `expectVersion` to fire.',
  }),
  mergedIntoId: z.string().nullable().optional(),
  replyVia: z
    .object({ id: z.string(), number: z.number().int(), source: z.string() })
    .nullable()
    .optional()
    .meta({
      description:
        'The ticket merged into this one the customer last wrote on: a reply goes back there, through its channel (`source`). Null when they last wrote here.',
    }),
  mergedFrom: z
    .array(
      z.object({
        id: z.string(),
        number: z.number().int(),
        title: z.string(),
        source: z.string(),
      }),
    )
    .optional()
    .meta({
      description:
        'The tickets merged into this one, oldest first: each keeps its own conversation, read there.',
    }),
  externalId: z.string().nullable().meta({
    description: 'The API caller’s own reference to this ticket.',
  }),
  apiClientName: z.string().nullable().meta({
    description:
      'For a ticket that came through the API: the name of the access that created it, the customer’s system.',
  }),
  hasMailThread: z.boolean().meta({
    description:
      'Whether an email thread is associated with this ticket, independently of its original source.',
  }),
  form: z
    .object({
      name: z.string(),
      email: z.string(),
      company: z.string().nullable(),
    })
    .nullable()
    .meta({
      description:
        'For a ticket made from the web form: the name, address and company the person filled in, as they wrote them.',
    }),
  replyChannelOff: z
    .enum([
      'feishu',
      'slack',
      'whatsapp',
      'discord',
      'teams',
      'wechat',
      'portal',
      'api',
    ])
    .nullable()
    .meta({
      description:
        'The ticket’s channel when it is turned off and no mail thread answers instead: a reply is refused (`CHANNEL_OFF`).',
    }),
  portalVisible: z.boolean().meta({
    description:
      'Whether the customer portal shows this ticket and its replies: a portal ticket someone there may see.',
  }),
  portalAudience: z.enum(['contact', 'company']).nullable().meta({
    description:
      'Who sees it there: its contact, or the company’s contacts when the company shares tickets.',
  }),
  taskCount: z.number().int().nullable().meta({
    description: 'Linked tasks the caller may view; null without tasks `view`.',
  }),
  descriptionFiles: SupportFile.array().meta({
    description: 'The files sent with the ticket when it was created.',
  }),
  approvalCount: z.number().int().nullable().meta({
    description: 'The ticket’s approvals; null without any approvals action.',
  }),
  available: AvailableTransition.array(),
  can: z.object({
    handle: z.boolean(),
    assign: z.boolean(),
    claim: z.boolean(),
    delete: z.boolean().meta({
      description:
        'Entered by hand, and this caller may delete tickets; approvals on it can still refuse the delete.',
    }),
  }),
}).meta({ ref: 'SupportTicketDetail' });

export const CreateTicketInput = z.strictObject({
  title: NameWithin(TICKET_TITLE_WIDTH, 255),
  description: RequestText.nullable().optional(),
  fileIds: FileIds,
  companyId: Id,
  contactId: Id,
  priority: Priority.default(DEFAULT_PRIORITY),
  tagIds: z.array(Id).max(20).optional(),
  ownerId: Id.nullable().optional().meta({
    description:
      'Yourself or null without `assign`; anyone with it. Defaults to nobody.',
  }),
});

export const ClaimTicketInput = z.strictObject({
  version: z.number().int().min(0).meta({
    description: 'The ticket `version` as it was read.',
  }),
});

export const UpdateTicketInput = z
  .strictObject({
    version: z.number().int().min(0).meta({
      description: 'The ticket `version` as it was read.',
    }),
    title: Name(255).optional(),
    description: LongText.nullable().optional(),
    priority: Priority.optional(),
    tagIds: z.array(Id).max(20).optional(),
    ownerId: Id.nullable().optional(),
    participantIds: z.array(Id).max(50).optional(),
    serviceId: Id.optional(),
  })
  .refine((input) => Object.keys(input).length > 1, {
    message: 'Send at least one field to change.',
  });

export const ServiceOption = z
  .object({
    id: z.string().meta({ description: 'The service id.' }),
    name: z.string(),
    isDefault: z.boolean(),
    companyServiceId: z.string().nullable(),
    startDate: z.iso.date().nullable(),
    endDate: z.iso.date().nullable(),
    termStatus: z.enum(SERVICE_TERM_STATUSES).nullable(),
  })
  .meta({ ref: 'SupportTicketServiceOption' });

// Timeline

export const Entry = z
  .object({
    id: z.string(),
    ticketId: z.string(),
    at: Instant,
    type: EntryType,
    actorType: z.enum(ACTOR_TYPES),
    actorId: z.string().nullable(),
    actor: Named.nullable(),
    content: z.string().nullable(),
    action: z.string().nullable(),
    changes: z
      .array(
        z.object({
          field: z.string(),
          // An id, a key, a list of ids or a time: whatever the field holds; labels come from `refs`.
          from: z.unknown(),
          to: z.unknown(),
        }),
      )
      .nullable(),
    customerVisible: z.boolean(),
    agentRunId: z.string().nullable(),
    agentExecutionId: z.string().nullable(),
    agentCapability: z.string().nullable().meta({
      description:
        'What the agent run behind it was doing (`triage`, `investigation`, …): names the agent’s own entries.',
    }),
    agentFlag: z.enum(['open', 'flagged']).nullable().meta({
      description:
        'For a reply the automatic reply sent by itself: `open` while a colleague may mark it wrong (`POST /tickets/:ticketId/agentReplies/:runId/flag`), `flagged` once one has; null otherwise.',
    }),
    agentEdited: z.boolean().meta({
      description:
        'For a reply a colleague sent from the customer agent’s draft, whether they changed its words first.',
    }),
    agentName: z.string().nullable().meta({
      description:
        'For a reply the customer agent sent by itself, the name Agent settings give it; null when none is set, or for any other entry.',
    }),
    trigger: z.string().nullable(),
    authorizedBy: Named.nullable(),
    viaAgent: z.boolean().meta({
      description:
        'Whether an agent run is behind it: the agent’s own change or note, or a reply a person sent from its draft.',
    }),
    editedAt: Instant.nullable().meta({
      description:
        'When its author last corrected it; only an internal note can change.',
    }),
    deletedAt: Instant.nullable().meta({
      description:
        'When an internal note was deleted: its words and files are gone for good, and it stands on the timeline to say so.',
    }),
    deletedBy: Named.nullable().meta({
      description: 'Who deleted it; null for an entry not deleted.',
    }),
    files: SupportFile.array().meta({
      description:
        'Sent with the entry. Editing a note changes its text, never its files.',
    }),
    channel: z.string().nullable().meta({
      description:
        'A customer message’s channel: `email`, a chat channel such as `feishu`, `portal` or `api`; null when it is not known, as for a message a colleague recorded.',
    }),
    original: z
      .object({ content: z.string(), language: z.string().nullable() })
      .nullable()
      .meta({
        description:
          'A reply translated before sending: what the colleague wrote, and in which language. Only the team sees it.',
      }),
  })
  .meta({ ref: 'SupportTicketEntry' });

export const EntryRefs = z.object({
  users: z.record(z.string(), z.object({ name: z.string() })),
  tags: z.record(z.string(), z.object({ name: z.string(), color: TagColor })),
  substatuses: z.record(
    z.string(),
    z.object({
      key: z.string(),
      name: z.string().nullable(),
      status: TicketState,
    }),
  ),
  services: z.record(z.string(), z.object({ name: z.string() })),
  tasks: z.record(z.string(), z.object({ number: z.number().int() })).meta({
    description:
      'The tasks the entries name, by id, with their numbers; a deleted task is absent.',
  }),
});

export const EntriesQuery = z.object({
  before: z.string().max(200).optional().meta({
    description:
      'The `meta.cursor` of the previous page: entries older than it.',
  }),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const EntriesMeta = z.object({
  hasMore: z.boolean(),
  cursor: z.string().nullable().meta({
    description: 'Pass as `before` for the page of older entries.',
  }),
  refs: EntryRefs,
});

export const CreateEntryInput = z
  .strictObject({
    type: z.enum(['reply', 'note']).meta({
      description:
        'A customer writes their own messages in the portal: nobody records one for them.',
    }),
    content: z.string().trim().max(30000).default('').meta({
      description: 'May be empty when files are sent.',
    }),
    fileIds: FileIds,
    agentDraftRunId: Id.optional().meta({
      description:
        'The agent’s draft this reply was written from; a reply records whether it went out as drafted or changed.',
    }),
    replyThroughId: Id.optional().meta({
      description:
        'With a reply on a ticket others were merged into: the ticket whose channels it goes through, this one or one of `mergedFrom`. Without it, where the customer last wrote (`replyVia`, else this ticket).',
    }),
    original: z
      .strictObject({
        content: z.string().trim().min(1).max(30000),
        // Null when its words do not tell which language it is in.
        language: z
          .string()
          .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u)
          .max(16)
          .nullable(),
      })
      .optional()
      .meta({
        description:
          'With a reply translated into the customer’s language before sending: what the colleague wrote, in that language. Kept for the team beside what was sent; the customer never sees it.',
      }),
    whatsappTemplate: z
      .strictObject({
        templateId: Id,
        values: z.record(z.string(), z.string().max(1024)),
      })
      .optional()
      .meta({
        description:
          'With a reply on a WhatsApp ticket: send this approved template with these variables. The words come from the template, so `content` is ignored.',
      }),
    then: z
      .strictObject({
        transition: z.enum(['pause', 'complete']),
        substatusId: Id.optional(),
        pausedUntil: z.iso.datetime({ offset: true }).optional(),
      })
      .optional()
      .meta({
        description:
          'With a reply: pause or complete the ticket in the same transaction. Refused, nothing is written.',
      }),
  })
  .refine(
    (input) =>
      input.content !== '' ||
      Boolean(input.fileIds?.length) ||
      Boolean(input.whatsappTemplate),
    {
      message: 'Write something or attach a file.',
      path: ['content'],
    },
  );

export const EntryParams = z.object({ ticketId: Id, entryId: Id });

export const UpdateNoteInput = z.strictObject({
  content: z.string().trim().max(30000).meta({
    description: 'May be empty only when the note has files.',
  }),
});

export const CreatedEntries = z.object({
  entries: Entry.array(),
  ticket: TicketDetail,
});

export const IdempotencyHeader = z.object({
  'idempotency-key': z.string().min(1).max(200),
});
