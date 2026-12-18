import { z } from 'zod';

import { TASK_STATES } from '../../lifecycles/tasks.js';
import { TICKET_STATES, TICKET_TITLE_WIDTH } from '../../support/values.js';
import {
  CountOnly,
  NameWithin,
  Page,
  PageSize,
  RequestText,
  Search,
} from './shared.js';
import { CompanyLogo } from './schemas.js';
import {
  AvailableTransition,
  FileIds,
  SubstatusRef,
  SupportFile,
} from './ticket-schemas.js';

// Request and response schemas of the tasks feature's endpoints.

const Id = z.string().min(1).max(64);
const Named = z.object({ id: z.string(), name: z.string() });
const Instant = z.iso.datetime();
const InstantInput = z.iso.datetime({ offset: true });

export const TaskState = z.enum(TASK_STATES);

export const TaskParams = z.object({ taskId: Id });
export const TicketTaskParams = z.object({ ticketId: Id, taskId: Id });

export const TicketRef = z
  .object({ id: z.string(), number: z.number().int(), title: z.string() })
  .meta({ ref: 'SupportTicketRef' });

export const TaskExternal = z
  .object({
    platform: z.string(),
    key: z
      .string()
      .meta({ description: '`Owner/Repo#12`, as GitHub writes it.' }),
    kind: z
      .enum(['issue', 'pull'])
      .meta({ description: 'An issue, or a pull request.' }),
    url: z.string(),
    syncStatus: z.enum(['synced', 'failed']),
    syncError: z.string().nullable().meta({
      description: 'Why the last read failed.',
    }),
    syncedAt: Instant.nullable(),
    assignee: z.string().nullable().meta({
      description:
        'Who the issue is assigned to on its platform, as it names them; null for nobody or not read yet.',
    }),
  })
  .meta({ ref: 'SupportTaskExternal' });

export const TaskSummary = z
  .object({
    id: z.string(),
    number: z.number().int().meta({ description: 'Shown as `T-<number>`.' }),
    title: z.string(),
    status: TaskState,
    ownerId: z.string(),
    owner: Named.nullable(),
    dueAt: Instant.nullable(),
    overdue: z.boolean().meta({
      description: 'Still to do and past its due time.',
    }),
    ticketCount: z.number().int(),
    tickets: TicketRef.array().meta({
      description: 'The first three linked tickets, in link order.',
    }),
    completedAt: Instant.nullable(),
    createdAt: Instant,
    updatedAt: Instant,
    external: TaskExternal.nullable().meta({
      description:
        'Where the task lives when it is not ours: its title, description and status follow that record.',
    }),
  })
  .meta({ ref: 'SupportTaskSummary' });

export const LinkedTicket = TicketRef.extend({
  status: z.enum(TICKET_STATES),
  substatus: SubstatusRef.nullable(),
  ownerId: z.string().nullable(),
  updatedAt: Instant.meta({
    description: 'When the ticket last changed, as the tickets lists sort by.',
  }),
  company: Named.extend({
    shortName: z.string().nullable().meta({
      description:
        'What the team calls the company, shown where space is tight; null shows the name.',
    }),
    logo: CompanyLogo.nullable(),
  }).nullable(),
}).meta({ ref: 'SupportTaskLinkedTicket' });

export const TaskDetail = TaskSummary.extend({
  description: z.string().nullable(),
  descriptionFiles: SupportFile.array().meta({
    description: 'The files the description was written with.',
  }),
  createdById: z.string().nullable(),
  createdBy: Named.nullable(),
  statusChangedAt: Instant,
  version: z.number().int().meta({
    description:
      'The lifecycle version: send it as `version` to PATCH and as `expectVersion` to fire.',
  }),
  tickets: LinkedTicket.array().meta({
    description: 'Every linked ticket, in link order.',
  }),
  available: AvailableTransition.array(),
  can: z.object({ handle: z.boolean(), delete: z.boolean() }),
}).meta({ ref: 'SupportTaskDetail' });

export const ListTasksQuery = z.object({
  view: z.enum(['all', 'mine']).default('all').meta({
    description: '`mine`: the tasks the caller owns.',
  }),
  status: z.enum([...TASK_STATES, 'all']).default('todo'),
  ownerId: Id.optional().meta({ description: 'Ignored with `view=mine`.' }),
  ticketId: Id.optional(),
  companyId: Id.optional().meta({
    description: 'Tasks linked to any ticket of the company.',
  }),
  contactId: Id.optional().meta({
    description: 'Tasks linked to any ticket of the contact.',
  }),
  overdue: z.enum(['true', 'false']).optional().meta({
    description: '`true`: only tasks still to do and past their due time.',
  }),
  platform: z
    .enum(['internal', 'github', 'linear', 'jira', 'studio'])
    .optional()
    .meta({
      description:
        'The integration a task follows an issue on; `internal` for a task of our own, following none.',
    }),
  due: z.enum(['overdue', 'week', 'none']).optional().meta({
    description:
      '`overdue`: still to do and past their due time, as `overdue=true`; `week`: still to do and due within the next seven days, not yet past; `none`: without a due time.',
  }),
  q: Search.meta({
    description: 'Words of the title, or a number, with or without `T-`.',
  }),
  page: Page,
  pageSize: PageSize,
  countOnly: CountOnly,
  sort: z
    .enum(['dueAt', 'status', 'updatedAt', 'createdAt'])
    .default('dueAt')
    .meta({
      description:
        '`status` orders by the stored state code. The title does not sort: the database does not order Chinese by pinyin.',
    }),
  order: z.enum(['asc', 'desc']).default('asc').meta({
    description: 'Tasks without a due time come last when sorted by it.',
  }),
});

export const CreateTaskInput = z
  .strictObject({
    // Held as a ticket's subject and description are, by width.
    title: NameWithin(TICKET_TITLE_WIDTH, 255).optional().meta({
      description:
        'Required, unless the task follows an issue: then it is the issue’s.',
    }),
    description: RequestText.nullable().optional(),
    fileIds: FileIds,
    ownerId: Id,
    dueAt: InstantInput.nullable().optional(),
    ticketIds: z.array(Id).max(20).optional().meta({
      description:
        'Tickets to link it to at once; `handle` on each is required.',
    }),
    externalUrl: z.string().trim().min(1).max(1024).optional().meta({
      description:
        'An issue for the task to follow from the start, as a link or its short form (`owner/repo#12` on GitHub, `ENG-123` on Linear): its title, description and status are then the issue’s.',
    }),
    externalRepo: z.string().trim().min(1).max(255).optional().meta({
      description:
        'Where to open a new issue with the title and description, which the task then follows: a GitHub repository as `owner/repository`, a Linear team by its key. Files cannot go with it.',
    }),
    externalAssignee: z.string().trim().min(1).max(255).optional().meta({
      description:
        'With `externalRepo`, who the new issue is given to on its platform, as `taskExternalAssignees` lists them; left out, the platform’s own default (on NocoBase Studio, the person with the owner’s email, else the default owner).',
    }),
    externalPlatform: z.string().min(1).max(16).optional().meta({
      description:
        'The platform `externalRepo` is on, `github` unless said; with `externalUrl`, the platform the link is on, where its short form could be another’s.',
    }),
  })
  .superRefine((input, context) => {
    if (input.externalAssignee !== undefined && !input.externalRepo)
      context.addIssue({
        code: 'custom',
        path: ['externalAssignee'],
        message: 'An assignee goes only with a new issue.',
      });
    if (input.externalRepo) {
      // A new issue takes the task's title and description; GitHub could not open our files.
      if (input.externalUrl !== undefined)
        context.addIssue({
          code: 'custom',
          path: ['externalUrl'],
          message: 'Follow an issue or open one, not both.',
        });
      // Files go with a new issue only where the platform takes them, which the route knows.
      if (input.title === undefined)
        context.addIssue({
          code: 'custom',
          path: ['title'],
          message: 'A title is required.',
        });
    } else if (input.externalUrl) {
      // Its words are the issue's: nothing of our own to send with it.
      for (const field of ['title', 'description', 'fileIds'] as const)
        if (input[field] !== undefined && input[field] !== null)
          context.addIssue({
            code: 'custom',
            path: [field],
            message: 'A task that follows an issue takes its words from it.',
          });
    } else if (input.title === undefined)
      context.addIssue({
        code: 'custom',
        path: ['title'],
        message: 'A title is required.',
      });
  });

export const GithubRepository = z
  .object({ fullName: z.string(), private: z.boolean() })
  .meta({ ref: 'SupportGithubRepository' });

export const TaskExternalPlatform = z
  .object({ platform: z.string() })
  .meta({ ref: 'SupportTaskExternalPlatform' });

export const UpdateTaskInput = z
  .strictObject({
    version: z.number().int().min(0).meta({
      description: 'The task `version` as it was read.',
    }),
    title: NameWithin(TICKET_TITLE_WIDTH, 255).optional(),
    description: RequestText.nullable().optional(),
    ownerId: Id.optional(),
    dueAt: InstantInput.nullable().optional(),
  })
  .refine((input) => Object.keys(input).length > 1, {
    message: 'Send at least one field to change.',
  });

export const TaskOptionsQuery = z.object({
  q: Search,
  excludeTicketId: Id.optional().meta({
    description: 'Leave out the tasks already linked to this ticket.',
  }),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const TaskEntry = z
  .object({
    id: z.string(),
    taskId: z.string(),
    at: Instant,
    type: z.enum(['note', 'activity']),
    actorType: z.enum(['person', 'system']),
    actorId: z.string().nullable(),
    actor: Named.nullable(),
    content: z.string().nullable(),
    action: z.string().nullable(),
    changes: z
      .array(
        z.object({
          field: z.string(),
          // An id, a state, a time, or `{ id, number, title }` for a ticket: whatever the field holds.
          from: z.unknown(),
          to: z.unknown(),
        }),
      )
      .nullable(),
    files: SupportFile.array().meta({
      description:
        'Sent with the note; notes are append-only, so are their files.',
    }),
  })
  .meta({ ref: 'SupportTaskEntry' });

export const TaskEntriesMeta = z.object({
  hasMore: z.boolean(),
  cursor: z.string().nullable().meta({
    description: 'Pass as `before` for the page of older entries.',
  }),
  refs: z.object({
    users: z.record(z.string(), z.object({ name: z.string() })),
    tickets: z.record(z.string(), TicketRef).meta({
      description: 'The tickets `ticketId` changes name.',
    }),
  }),
});

export const CreateTaskEntryInput = z
  .strictObject({
    type: z.literal('note'),
    content: z.string().trim().max(30000).default('').meta({
      description: 'May be empty when files are sent.',
    }),
    fileIds: FileIds,
  })
  .refine((input) => input.content !== '' || Boolean(input.fileIds?.length), {
    message: 'Write something or attach a file.',
    path: ['content'],
  });

export const CreatedTaskEntries = z.object({
  entries: TaskEntry.array(),
  task: TaskDetail,
});

export const LinkedTask = TaskSummary.extend({
  description: z.string().nullable().meta({
    description: 'For a preview of the task beside its row.',
  }),
  canUnlink: z.boolean().meta({
    description: 'The caller handles both the ticket and the task.',
  }),
}).meta({ ref: 'SupportLinkedTask' });

export const TicketOptionsQuery = z.object({
  q: Search,
  taskId: Id.optional().meta({
    description: 'Leave out the tickets already linked to this task.',
  }),
  limit: z.coerce.number().int().min(1).max(20).default(20),
});

export const TicketOption = TicketRef.extend({
  status: z.enum(TICKET_STATES),
  substatus: SubstatusRef.nullable(),
  company: Named.nullable(),
  mergedIntoNumber: z.number().int().nullable().meta({
    description:
      'The number of the ticket this one was merged into; such a ticket is offered but cannot be chosen.',
  }),
}).meta({ ref: 'SupportTaskTicketOption' });
