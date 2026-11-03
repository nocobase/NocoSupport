import { z } from 'zod';

import { APPROVAL_STATES, MAX_COMMENT } from '../../lifecycles/approvals.js';
import { APPROVAL_ITEM_NAME_MAX, TICKET_STATES } from '../../support/values.js';
import { NameWithin, Page, PageSize, Search, Version } from './shared.js';
import { AvailableTransition, FileIds, SupportFile } from './ticket-schemas.js';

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
    number: z.number().int().meta({ description: 'Shown as `AP-<number>`.' }),
    status: ApprovalState,
    item: ApprovalItemRef.nullable(),
    ticket: z
      .object({ id: z.string(), number: z.number().int(), title: z.string() })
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

export const ApprovalRuleRef = z
  .object({
    id: z.string(),
    item: ApprovalItemRef.nullable().meta({ description: 'Null: any item.' }),
    minAmount: AmountText.nullable(),
  })
  .meta({ ref: 'SupportApprovalRuleRef' });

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

export const ApprovalDetail = ApprovalSummary.extend({
  ticket: z
    .object({
      id: z.string(),
      number: z.number().int(),
      title: z.string(),
      status: z.enum(TICKET_STATES),
      company: Named.nullable(),
      canOpen: z
        .boolean()
        .meta({ description: 'Whether the caller may open the ticket.' }),
    })
    .nullable(),
  description: z.string().nullable(),
  approverSource: z.enum(['rule', 'manual']).nullable().meta({
    description:
      '`rule` when a rule picked the approver (`ruleId`), `manual` when the applicant did.',
  }),
  rule: ApprovalRuleRef.nullable().meta({
    description:
      'The rule that picked the approver, as it is now; null when the applicant chose, or it was deleted.',
  }),
  decisionComment: z.string().nullable(),
  statusChangedAt: Instant,
  version: z.number().int().meta({
    description:
      'The lifecycle version: send it as `version` to PATCH and as `expectVersion` to fire.',
  }),
  suggestedApprover: z
    .object({ approver: Named.nullable(), rule: ApprovalRuleRef })
    .nullable()
    .meta({
      description:
        'For a draft: whom the current rules would pick, skipping the applicant. Null when no rule applies.',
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
    copy: z.boolean().meta({
      description: '`create`, and the approval was rejected or withdrawn.',
    }),
  }),
  history: ApprovalHistoryEntry.array().meta({ description: 'Oldest first.' }),
  files: SupportFile.array().meta({
    description:
      'Editable by the applicant while a draft; fixed from submission.',
  }),
}).meta({ ref: 'SupportApprovalDetail' });

export const TicketApprovalRow = ApprovalSummary.extend({
  canOpen: z
    .boolean()
    .meta({ description: 'Whether the caller may open the approval.' }),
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
      'An approval number (with or without `AP-`), a ticket number (`NS-…`) or words of the ticket title.',
  }),
  page: Page,
  pageSize: PageSize,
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
  description: z.string().max(30000).nullable().optional(),
  approverId: Id.nullable().optional().meta({
    description:
      'Choose the approver yourself; leave it out to follow the approval rules.',
  }),
  submit: z.boolean().optional().meta({
    description:
      'Save and submit in one transaction; a refusal creates nothing.',
  }),
  fileIds: FileIds,
  copyFilesFrom: Id.optional().meta({
    description:
      'Copy every file of this approval (one the caller may open) onto the new draft, as files of its own.',
  }),
});

export const UpdateApprovalInput = z
  .strictObject({
    version: z.number().int().min(0),
    itemId: Id.optional(),
    amount: Amount.nullable().optional(),
    description: z.string().max(30000).nullable().optional(),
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

export const ApproverPreviewQuery = z.object({
  itemId: Id,
  amount: z.coerce.number().finite().min(0).optional(),
});

export const ApproverPreview = z
  .object({ approver: Named.nullable(), rule: ApprovalRuleRef })
  .nullable()
  .meta({ ref: 'SupportApproverPreview' });

export const ApproversQuery = z.object({
  q: Search,
  limit: z.coerce.number().int().min(1).max(500).default(50),
  includeSelf: z.enum(['true', 'false']).optional().meta({
    description:
      'The rules editor lists the caller too; the approval form leaves it out.',
  }),
});

export const TicketOptionsQuery = z.object({
  q: Search.meta({
    description: 'A ticket number (`NS-1009`, `1009`) or words of the title.',
  }),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const ApprovalTicketOption = z
  .object({
    id: z.string(),
    number: z.number().int(),
    title: z.string(),
    company: Named.nullable(),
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

export const ApprovalItemParams = z.object({ itemId: Id });
export const ApprovalItemsQuery = z.object({
  enabled: z.enum(['true', 'false']).optional(),
});

export const CreateApprovalItemInput = z.strictObject({
  name: NameWithin(APPROVAL_ITEM_NAME_MAX),
  sort: z.number().int().min(-100000).max(100000).default(0),
  enabled: z.boolean().default(true),
});

export const UpdateApprovalItemInput = z.strictObject({
  version: Version,
  name: NameWithin(APPROVAL_ITEM_NAME_MAX).nullable().optional().meta({
    description: 'Null puts a built-in back to its translated label.',
  }),
  sort: z.number().int().min(-100000).max(100000).optional(),
  enabled: z.boolean().optional(),
});

export const ApprovalRule = z
  .object({
    id: z.string(),
    itemId: z.string().nullable().meta({ description: 'Null: any item.' }),
    item: ApprovalItemRef.extend({ enabled: z.boolean() }).nullable(),
    minAmount: AmountText.nullable().meta({
      description:
        'The rule applies from this amount on; null: any amount, and requests without one.',
    }),
    approverId: z.string(),
    approver: NamedOrNull.extend({
      enabled: z.boolean().meta({
        description:
          'False when the approver is disabled, gone or not a colleague: matching skips the rule.',
      }),
    }),
    sort: z.number().int(),
    enabled: z.boolean(),
    updatedAt: Instant,
    version: z.number().int(),
  })
  .meta({ ref: 'SupportApprovalRule' });

export const ApprovalRuleParams = z.object({ ruleId: Id });

export const ApprovalRuleInput = z.strictObject({
  itemId: Id.nullable().default(null),
  minAmount: Amount.nullable().default(null),
  approverId: Id,
  sort: z.number().int().min(-100000).max(100000).optional().meta({
    description: 'Leave it out to put the rule last.',
  }),
  enabled: z.boolean().default(true),
});

export const ReorderApprovalRulesInput = z.strictObject({
  order: z
    .array(z.strictObject({ id: Id, version: Version }))
    .min(1)
    .max(1000)
    .meta({
      description:
        'Every rule, in the new matching order, with the version that was read.',
    }),
});

export const UpdateApprovalRuleInput = z.strictObject({
  version: Version,
  itemId: Id.nullable().optional(),
  minAmount: Amount.nullable().optional(),
  approverId: Id.optional(),
  sort: z.number().int().min(-100000).max(100000).optional(),
  enabled: z.boolean().optional(),
});

export const DecisionInput = z.object({
  comment: z.string().max(MAX_COMMENT).optional(),
});
