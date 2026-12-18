import { z } from 'zod';

import { APPROVAL_STATES } from '../../lifecycles/approvals.js';
import { TICKET_STATES } from '../../support/values.js';
import { CompanyLogo } from './schemas.js';
import { CountOnly, Page, PageSize, RequestText, Search } from './shared.js';
import {
  AvailableTransition,
  FileIds,
  SubstatusRef,
  SupportFile,
} from './ticket-schemas.js';

// Request and response schemas of the approvals feature's endpoints.

const Id = z.string().min(1).max(64);
const Named = z.object({ id: z.string(), name: z.string() });
const Instant = z.iso.datetime();
/** Up to twelve digits before the point and two after; no currency in phase one. */
const AmountNumber = z
  .number()
  .finite()
  .min(0)
  .max(999_999_999_999.99)
  .refine((value) => Math.round(value * 100) === value * 100, {
    message: 'Use at most two decimal places.',
  });
/** An amount sent as a number or as decimal text (`"1000.50"`). */
const Amount = z.union([
  AmountNumber,
  z
    .string()
    .trim()
    .regex(
      /^\d{1,12}(?:\.\d{1,2})?$/,
      'Enter an amount with at most two decimal places.',
    ),
]);
/** Amounts are answered as text with two decimals, such as `"1000.00"`, so nothing is lost to floating point. */
const AmountText = z
  .string()
  .meta({ description: 'Two decimals, such as `"1000.00"`.' });
const NamedOrNull = z.object({ id: z.string(), name: z.string().nullable() });

export const ApprovalState = z.enum(APPROVAL_STATES);
export const ApprovalParams = z.object({ approvalId: Id });

export const ApprovalItemRef = z
  .object({ id: z.string(), key: z.string(), name: z.string().nullable() })
  .meta({ ref: 'SupportApprovalItemRef' });

export const ApprovalSummary = z
  .object({
    id: z.string(),
    number: z.number().int().meta({ description: 'Shown as `A-<number>`.' }),
    status: ApprovalState,
    item: ApprovalItemRef.nullable(),
    ticket: z
      .object({
        id: z.string(),
        number: z.number().int(),
        title: z.string(),
        owner: Named.nullable().meta({
          description:
            "The ticket's owner now, which is the approval's owner: never set on the approval itself.",
        }),
        company: Named.extend({
          shortName: z.string().nullable(),
          logo: CompanyLogo.nullable(),
        }).nullable(),
      })
      .nullable(),
    amount: AmountText.nullable(),
    applicant: Named.nullable(),
    approver: Named.nullable(),
    submittedAt: Instant.nullable(),
    decidedAt: Instant.nullable(),
    createdAt: Instant,
    updatedAt: Instant,
  })
  .meta({ ref: 'SupportApprovalSummary' });

export const ApprovalHistoryEntry = z
  .object({
    transition: z.string().meta({
      description:
        '`create` for the draft, then `submit`, `approve`, `reject` or `withdraw`.',
    }),
    from: ApprovalState.nullable(),
    to: ApprovalState,
    at: Instant,
    actor: NamedOrNull,
    comment: z.string().nullable(),
    approver: Named.nullable().meta({
      description: 'On `submit`: who was to decide.',
    }),
  })
  .meta({ ref: 'SupportApprovalHistoryEntry' });

export const ApprovalComment = z
  .object({
    id: z.string(),
    author: NamedOrNull,
    content: z.string().meta({ description: 'Markdown.' }),
    at: Instant,
  })
  .meta({ ref: 'SupportApprovalComment' });

export const ApprovalActivity = z
  .object({
    id: z.string(),
    action: z.enum([
      'ticketChanged',
      'itemChanged',
      'approverChanged',
      'descriptionChanged',
    ]),
    actor: NamedOrNull,
    from: z.unknown().meta({
      description:
        'A ticket `{ id, number, title }`, an item `{ id, key, name }` or a person `{ id, name }` as it read before; null for a description.',
    }),
    to: z.unknown().meta({ description: 'As `from`, after.' }),
    at: Instant,
  })
  .meta({ ref: 'SupportApprovalActivity' });

export const CreateApprovalCommentInput = z.object({
  content: z
    .string()
    .trim()
    .min(1)
    .max(30_000)
    .meta({ description: 'Markdown, as a task comment.' }),
});

export const ApprovalDetail = ApprovalSummary.extend({
  ticket: z
    .object({
      id: z.string(),
      number: z.number().int(),
      title: z.string(),
      status: z.enum(TICKET_STATES),
      substatus: SubstatusRef.nullable(),
      updatedAt: Instant.meta({ description: 'When the ticket last changed.' }),
      owner: Named.nullable(),
      company: Named.extend({
        shortName: z.string().nullable(),
        logo: CompanyLogo.nullable(),
      }).nullable(),
      canOpen: z
        .boolean()
        .meta({ description: 'Whether the caller may open the ticket.' }),
    })
    .nullable(),
  description: z.string().nullable(),
  approverSource: z.enum(['rule', 'manual']).nullable().meta({
    description:
      "`rule` when the item's approvers setting named this one person, `manual` when the applicant chose.",
  }),
  decisionComment: z.string().nullable(),
  statusChangedAt: Instant,
  version: z.number().int().meta({
    description:
      'The lifecycle version: send it as `version` to PATCH and as `expectVersion` to fire.',
  }),
  approverChoices: z.object({ approvers: Named.array() }).nullable().meta({
    description:
      "For a draft: whom the item's approvers setting offers, without the applicant; empty means anyone. Null after submission.",
  }),
  isApplicant: z.boolean(),
  isApprover: z.boolean(),
  available: AvailableTransition.array(),
  can: z.object({
    edit: z.boolean(),
    delete: z.boolean(),
    submit: z.boolean(),
    withdraw: z.boolean(),
    decide: z.boolean(),
  }),
  history: ApprovalHistoryEntry.array().meta({ description: 'Oldest first.' }),
  comments: ApprovalComment.array().meta({ description: 'Oldest first.' }),
  activities: ApprovalActivity.array().meta({
    description:
      'What its applicant changed before submitting, oldest first: the item and the approver as they read then.',
  }),
  files: SupportFile.array().meta({
    description:
      'Editable by the applicant while a draft; fixed from submission.',
  }),
}).meta({ ref: 'SupportApprovalDetail' });

export const TicketApprovalRow = ApprovalSummary.extend({
  canOpen: z
    .boolean()
    .meta({ description: 'Whether the caller may open the approval.' }),
  description: z.string().nullable().meta({
    description:
      "Its description as Markdown, for the row's preview; null when there is none or the caller may not open it.",
  }),
  decisionComment: z.string().nullable().meta({
    description:
      "The approver's comment on approving or rejecting, for the row's preview; null when there is none or the caller may not open it.",
  }),
}).meta({ ref: 'SupportTicketApprovalRow' });

export const ListApprovalsQuery = z.object({
  view: z.enum(['approver', 'mine', 'all']).default('all').meta({
    description:
      '`approver`: the caller decides them (any status; needs `decide` or `view`); `mine`: the caller applied (needs `create` or `view`); `all`: needs `view`.',
  }),
  status: ApprovalState.optional(),
  itemId: Id.optional(),
  ticketId: Id.optional(),
  q: Search.meta({
    description:
      'An approval number (with or without `A-`), a ticket number (`#…`) or words of the ticket title.',
  }),
  page: Page,
  pageSize: PageSize,
  countOnly: CountOnly,
  sort: z
    .enum(['updatedAt', 'submittedAt', 'amount', 'number', 'status'])
    .default('updatedAt')
    .meta({
      description:
        '`status` orders by the stored state code, the latest update first within a state; approvals without the sorted value come last.',
    }),
  order: z.enum(['asc', 'desc']).default('desc'),
});

export const CreateApprovalInput = z.strictObject({
  ticketId: Id,
  itemId: Id,
  amount: Amount.nullable().optional(),
  description: RequestText.nullable().optional(),
  approverId: Id.nullable().optional().meta({
    description:
      'Choose the approver yourself; leave it out to follow the approval rules.',
  }),
  submit: z.boolean().optional().meta({
    description:
      'Save and submit in one transaction; a refusal creates nothing.',
  }),
  fileIds: FileIds,
});

export const UpdateApprovalInput = z
  .strictObject({
    version: z.number().int().min(0),
    ticketId: Id.optional().meta({
      description:
        "A draft's only, to a ticket the caller may handle: one withdrawn stays on the ticket its history is written on.",
    }),
    itemId: Id.optional(),
    amount: Amount.nullable().optional(),
    description: RequestText.nullable().optional(),
    approverId: Id.nullable().optional().meta({
      description: 'Null goes back to the approval rules.',
    }),
    submit: z.boolean().optional().meta({
      description:
        'Save and submit in one transaction; a refusal saves nothing, the draft keeps its values.',
    }),
    fileIds: z.array(Id).max(50).optional().meta({
      description:
        'The draft’s whole set of files: ids it holds stay, the caller’s unattached uploads are attached, the others go back to the uploader and expire. Fixed once submitted.',
    }),
  })
  .refine((input) => Object.keys(input).length > 1, {
    message: 'Send at least one field to change.',
  });

export const ApproverOption = z
  .object({
    id: z.string().meta({ description: '`user:<id>` or `role:<key>`.' }),
    type: z.enum(['user', 'role']),
    name: z.string().nullable().meta({ description: "A person's name." }),
    title: z
      .union([
        z.string(),
        z.object({ key: z.string(), ns: z.string().optional() }),
      ])
      .nullable()
      .meta({
        description:
          "A role's title as stored: text, or a translation reference; null without one.",
      }),
  })
  .meta({ ref: 'SupportApproverOption' });

export const ApproverOptionsQuery = z.object({
  q: Search,
  ids: z.string().max(4000).optional().meta({
    description:
      'Comma-separated `user:<id>` and `role:<key>`: these, for showing what is already chosen.',
  }),
});

export const ApproverPreviewQuery = z.object({ itemId: Id });

export const ApproverPreview = z
  .object({
    approvers: Named.array().meta({
      description:
        'One person: they decide. Several: the applicant picks one of them. None: the applicant picks anyone.',
    }),
  })
  .meta({ ref: 'SupportApproverPreview' });

export const ApproversQuery = z.object({
  q: Search,
  limit: z.coerce.number().int().min(1).max(500).default(50),
  includeSelf: z.enum(['true', 'false']).optional().meta({
    description:
      'The approvers setting lists the caller too; the approval form leaves it out.',
  }),
  itemId: Id.optional().meta({
    description:
      "Only the people this item's approvers setting offers the caller, when it offers any.",
  }),
});

export const TicketOptionsQuery = z.object({
  q: Search.meta({
    description: 'A ticket number (`#1009`, `1009`) or words of the title.',
  }),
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

// Settings

export const ApprovalItem = z
  .object({
    id: z.string(),
    key: z.string(),
    name: z.string().nullable().meta({
      description:
        'Null for a built-in shown with the translated label of its `key`.',
    }),
    builtIn: z.boolean(),
    sort: z.number().int(),
    enabled: z.boolean(),
    approvalCount: z.number().int(),
    updatedAt: Instant,
    version: z.number().int(),
  })
  .meta({ ref: 'SupportApprovalItem' });

export const ApprovalItemsQuery = z.object({
  enabled: z.enum(['true', 'false']).optional(),
});
