import { z } from 'zod';

import {
  APPROVAL_ITEMS,
  APPROVAL_SORTS,
  APPROVAL_STATES,
  APPROVAL_VIEWS,
} from '../../support/approvals.js';
import { TICKET_STATES } from '../../support/values.js';
import { CompanyLogo } from './schemas.js';
import { CountOnly, Page, PageSize, Search } from './shared.js';
import { SubstatusRef, SupportFile } from './ticket-schemas.js';

// Request and response schemas of what the approvals pages read (`server/support/approvals.ts`).

const Named = z.object({ id: z.string(), name: z.string() });
const Instant = z.iso.datetime();

export const ApprovalState = z.enum(APPROVAL_STATES);
/** The plugin's document id, a positive integer. */
export const ApprovalParams = z.object({
  approvalId: z.string().regex(/^[1-9]\d{0,14}$/u),
});
export const TicketApprovalsParams = z.object({
  ticketId: z.string().min(1).max(64),
});

const Ticket = z.object({
  id: z.string(),
  number: z.number().int(),
  title: z.string(),
  owner: Named.nullable(),
  company: Named.extend({
    shortName: z.string().nullable(),
    logo: CompanyLogo.nullable(),
  }).nullable(),
});

export const ApprovalSummary = z
  .object({
    id: z.string(),
    number: z.number().int().meta({ description: 'Shown as `A-<number>`.' }),
    status: ApprovalState,
    withdrawnToRevise: z.boolean().meta({
      description:
        'Whether a `returned` approval was withdrawn by its applicant rather than sent back by an approver.',
    }),
    item: z.string().nullable().meta({
      description: "The item's key; null on a draft that has none yet.",
    }),
    ticket: Ticket.nullable(),
    amount: z
      .string()
      .nullable()
      .meta({ description: 'Two decimals, such as `"1000.00"`.' }),
    applicant: Named.nullable(),
    approvers: Named.array().meta({
      description:
        'While it runs, everyone it waits on, any of whom may decide; afterwards, who acted last.',
    }),
    submittedAt: Instant.nullable(),
    decidedAt: Instant.nullable(),
    statusChangedAt: Instant,
    createdAt: Instant,
    updatedAt: Instant,
  })
  .meta({ ref: 'SupportApprovalSummary' });

export const ApprovalHistoryEntry = z
  .object({
    id: z.string(),
    action: z.string().meta({
      description:
        '`create` for the draft, then the approval’s own events, such as `submit`, `approve`, `return` or `comment`.',
    }),
    at: Instant,
    actor: Named.nullable(),
    comment: z.string().nullable(),
    changes: z
      .object({ field: z.string(), from: z.unknown(), to: z.unknown() })
      .array()
      .meta({
        description:
          'On `resubmit`: what the applicant changed since it was returned.',
      }),
  })
  .meta({ ref: 'SupportApprovalHistoryEntry' });

export const ApprovalDetail = ApprovalSummary.extend({
  ticket: Ticket.extend({
    status: z.enum(TICKET_STATES),
    substatus: SubstatusRef.nullable(),
    updatedAt: Instant,
    canOpen: z
      .boolean()
      .meta({ description: 'Whether the caller may open the ticket.' }),
  }).nullable(),
  description: z.string().nullable(),
  decisionComment: z.string().nullable(),
  isApplicant: z.boolean(),
  task: z
    .object({
      id: z.string(),
      revision: z.number().int(),
      approve: z.boolean(),
      reject: z.boolean(),
      return: z.boolean(),
      needsComment: z.object({
        approve: z.boolean(),
        reject: z.boolean(),
        return: z.boolean(),
      }),
    })
    .nullable()
    .meta({
      description:
        "The caller's task to decide it: send `revision` with the decision to `/approvalFlows/tasks/{id}/{approve|reject|return}`.",
    }),
  returnedRun: z
    .object({ runId: z.string(), revision: z.number().int() })
    .nullable()
    .meta({
      description:
        'The round that came back to the caller: send both with `/approvalFlows/documents/{id}/resubmit`, which refuses a later return without them.',
    }),
  can: z
    .object({
      edit: z.boolean(),
      delete: z.boolean(),
      submit: z.boolean(),
      resubmit: z.boolean(),
      withdraw: z.boolean(),
      cancel: z.boolean(),
      comment: z.boolean(),
    })
    .meta({
      description:
        'What the approvals plugin lets the caller do now, by its own routes under `/approvalFlows/documents/{id}`.',
    }),
  history: ApprovalHistoryEntry.array().meta({ description: 'Oldest first.' }),
  files: SupportFile.array(),
}).meta({ ref: 'SupportApprovalDetail' });

export const TicketApprovalRow = ApprovalSummary.extend({
  canOpen: z
    .boolean()
    .meta({ description: 'Whether the caller may open the approval.' }),
  description: z.string().nullable().meta({
    description: 'Null when there is none or the caller may not open it.',
  }),
  decisionComment: z.string().nullable().meta({
    description: 'Null when there is none or the caller may not open it.',
  }),
}).meta({ ref: 'SupportTicketApprovalRow' });

export const ListApprovalsQuery = z.object({
  view: z.enum(APPROVAL_VIEWS).default('approver').meta({
    description:
      '`approver`: the caller decides or decided them; `mine`: the caller applied; `all`: every approval, needs `approvalFlows.documents` `view`.',
  }),
  status: ApprovalState.optional(),
  item: z.enum(APPROVAL_ITEMS).optional(),
  q: Search.meta({
    description:
      'An approval number (with or without `A-`), a ticket number or words of the ticket title.',
  }),
  page: Page,
  pageSize: PageSize,
  countOnly: CountOnly,
  sort: z.enum(APPROVAL_SORTS).default('updatedAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

export const TicketOptionsQuery = z.object({
  q: Search,
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const ApprovalTicketOption = z
  .object({
    id: z.string(),
    number: z.number().int(),
    title: z.string(),
    substatus: SubstatusRef.nullable(),
    owner: Named.nullable(),
    company: Named.nullable(),
    mergedIntoNumber: z.number().int().nullable().meta({
      description:
        'The number of the ticket this one was merged into; such a ticket is offered but cannot be chosen.',
    }),
  })
  .meta({ ref: 'SupportApprovalTicketOption' });
