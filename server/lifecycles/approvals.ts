import {
  defineLifecycle,
  LifecycleError,
  normalizeReviewerSelections,
  type JsonObject,
  type JsonValue,
  type Lifecycle,
  type LifecycleActor,
  type LifecycleRecord,
  type ParameterGroup,
  type ReviewerSelection,
  type TransitionContext,
  type TransitionHookContext,
} from '@nocobase/lifecycle';

// A business approval: an agent asks for a decision on something a ticket needs — a refund, a discount, work outside
// the service — and one person decides it. This is a single-approver process: the commercial approval plugin
// (multi-level approval, countersigning, added approvers, reassignment, approval tasks) is not available, so none of
// that is here; adopting the plugin later means migrating these records. Approving records the decision only: it
// pays, discounts or extends nothing, which stays a separate act of whoever carries it out.
//
// The approver is fixed when the approval is submitted. Each approval item has its approvers in this lifecycle's
// `approvers` parameters, people or roles, the supervisor role until changed: when they come to one person, that
// person decides; to several, the applicant picks one of them; to nobody, the applicant picks any colleague. Later changes to the setting do not touch
// a submitted approval. The lifecycle, transition and state names are stored in the log: never rename them.

export const APPROVAL_LIFECYCLE = 'approvals';

/** The approval items, fixed in code (the seeds write them); never rename a key, approvals and parameters name it. */
export const APPROVAL_ITEM_KEYS = [
  'refund',
  'discount',
  'extendService',
  'outOfScope',
  'other',
] as const;
export type ApprovalItemKey = (typeof APPROVAL_ITEM_KEYS)[number];

/** What an approver can be named as: one person, or everyone who holds a role. */
export const APPROVER_SELECTION_TYPES = ['user', 'role'] as const;

export const APPROVERS_GROUP = 'approvers';

/** Every item's approvers before anyone sets them: whoever holds the supervisor role. */
const DEFAULT_APPROVERS: readonly ReviewerSelection[] = [
  { group: 1, type: 'role', referenceId: 'support-supervisor' },
];

/** Each item's approvers, as reviewer selections. */
export type ApprovalParameters = Readonly<
  Record<ApprovalItemKey, readonly ReviewerSelection[]>
>;

/**
 * An item's approvers as reviewer selections (groups from 1: the same group must all hold, separate groups are
 * alternatives). Stored as an `object` field rather than the `reviewers` type, which needs at least one selection:
 * here an empty list is a real value, "nobody set, the applicant chooses".
 */
function parseApprovers(value: unknown): JsonValue {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value) && value.length === 0) return [];
  return normalizeReviewerSelections(value, APPROVER_SELECTION_TYPES);
}

const approvers: ParameterGroup = {
  key: APPROVERS_GROUP,
  title: 'Approvers',
  schemaVersion: 1,
  fields: Object.fromEntries(
    APPROVAL_ITEM_KEYS.map((key) => [
      key,
      {
        type: 'object',
        title: `Approvers of ${key}`,
        bindings: [{ transition: 'submit' }],
        parse: parseApprovers,
      },
    ]),
  ),
};

export const APPROVAL_STATES = [
  'draft',
  'pending',
  'approved',
  'rejected',
  'withdrawn',
] as const;
export type ApprovalState = (typeof APPROVAL_STATES)[number];

/**
 * Still the applicant's, as NocoCRM has it: a draft, or one they withdrew. Either may be edited, deleted and submitted
 * (again); a withdrawn one keeps saying it was submitted once and pulled back.
 */
export const APPLICANT_STATES: readonly ApprovalState[] = [
  'draft',
  'withdrawn',
];
export const isApplicantState = (status: unknown): boolean =>
  APPLICANT_STATES.includes(status as ApprovalState);

export interface Approval extends LifecycleRecord {
  readonly status: ApprovalState;
  readonly number: number;
  readonly itemId: string;
  readonly ticketId: string;
  readonly amount?: unknown;
  readonly description?: string | null;
  readonly applicantId: string;
  readonly approverId?: string | null;
  readonly approverSource?: 'rule' | 'manual' | null;
}

export interface ApprovalItemRef {
  readonly id: string;
  readonly key: string;
  readonly name: string | null;
  readonly enabled: boolean;
}

/** `rule`: the item's approvers setting named this one person (the stored word predates the setting). */
export interface ApproverChoice {
  readonly approverId: string;
  readonly source: 'rule' | 'manual';
}

export interface ApprovalActivity {
  readonly at: Date;
  readonly actor: LifecycleActor;
  readonly action: string;
  readonly changes: readonly {
    readonly field: string;
    readonly from: unknown;
    readonly to: unknown;
  }[];
}

/** What the lifecycle reads and writes outside the approval, bound to the transition's transaction. */
export interface ApprovalLifecycleServices {
  readonly approvals: {
    item(id: string): Promise<ApprovalItemRef | undefined>;
    /** Whether a person may decide approvals: an enabled colleague, never a customer account. */
    eligibleApprover(userId: string): Promise<boolean>;
    /** A person's display name, for the ticket's timeline. */
    personName(userId: string): Promise<string | null>;
    /**
     * Whom the item's approvers setting names, without the applicant and anyone who can no longer decide. With
     * `selections`, the setting as the approval was created with it; without, as it is set now.
     */
    configuredApprovers(input: {
      itemKey: string;
      applicantId: string;
      selections?: readonly ReviewerSelection[];
    }): Promise<readonly string[]>;
  };
  readonly timeline: {
    /** Writes an activity entry on the approval's ticket, and moves the ticket's `updatedAt`. */
    ticket(ticketId: string, entry: ApprovalActivity): Promise<void>;
  };
  readonly inbox: {
    /**
     * Tells the approver an approval waits on them, or the applicant how it was decided, and settles the waiting
     * decision; never fails the transition.
     */
    approval(
      record: Approval,
      fact: 'submitted' | 'approved' | 'rejected' | 'withdrawn',
      actorId: string | null,
    ): Promise<void>;
  };
}

export interface ApprovalTypes {
  record: Approval;
  state: ApprovalState;
  parameters: ApprovalParameters;
  services: ApprovalLifecycleServices;
}

type Context = TransitionContext<ApprovalTypes>;

export const MAX_COMMENT = 2000;

/** Why a draft cannot be submitted yet, field by field: the routes answer these reasons. */
export interface SubmitProblem {
  readonly field: 'itemId' | 'description' | 'approverId';
  readonly reason:
    | 'ITEM_INVALID'
    | 'ITEM_DISABLED'
    | 'DESCRIPTION_REQUIRED'
    | 'APPROVER_REQUIRED'
    | 'APPROVER_IS_APPLICANT'
    | 'APPROVER_INVALID'
    | 'APPROVER_NOT_CONFIGURED';
  readonly message: string;
}

/** A refused submission: `INVALID_INPUT` with every problem, each carrying its reason. */
export class SubmitRefused extends LifecycleError {
  readonly submitProblems: readonly SubmitProblem[];
  constructor(problems: readonly SubmitProblem[]) {
    super('INVALID_INPUT', problems[0].message, {
      problems: problems.map(({ field, message }) => ({ field, message })),
    });
    this.submitProblems = problems;
  }
}

/** An amount as a number, or null; decimals come back from the database as text. */
export function amountOf(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

const applicantOnly = ({ record, actor }: Context) =>
  actor.id === record.applicantId || {
    code: 'APPLICANT_ONLY',
    message: 'Only the applicant can do this.',
  };

/** The assigned approver decides, and never on their own request. */
const approverOnly = ({ record, actor }: Context) => {
  if (actor.id === record.applicantId)
    return {
      code: 'NO_SELF_APPROVAL',
      message: 'Nobody decides their own approval.',
    };
  return (
    (Boolean(record.approverId) && actor.id === record.approverId) || {
      code: 'APPROVER_ONLY',
      message: 'Only the assigned approver can decide.',
    }
  );
};

function commentOf(input: JsonObject): string | null {
  const comment =
    typeof input.comment === 'string' ? input.comment.trim() : null;
  return comment ? comment : null;
}

const commentShape = (required: boolean) => (input: JsonObject) => {
  const problems: { field: string; message: string }[] = [];
  if (
    input.comment !== undefined &&
    input.comment !== null &&
    typeof input.comment !== 'string'
  )
    problems.push({ field: 'comment', message: 'Enter text.' });
  else if (required && !commentOf(input))
    problems.push({
      field: 'comment',
      message: 'Say why the request is rejected.',
    });
  else if (
    typeof input.comment === 'string' &&
    input.comment.length > MAX_COMMENT
  )
    problems.push({
      field: 'comment',
      message: `Use at most ${MAX_COMMENT} characters.`,
    });
  return problems;
};

/**
 * What the ticket's timeline says about the approval: text-safe facts, readable after any later change. A built-in
 * item has no name (`approvalItemName` null): the page shows the translated label of `approvalItemKey`.
 */
const FACTS = {
  approvalSubmitted: 'submitted',
  approvalApproved: 'approved',
  approvalRejected: 'rejected',
  approvalWithdrawn: 'withdrawn',
} as const;

async function recordOnTicket(
  context: TransitionHookContext<ApprovalTypes>,
  action: keyof typeof FACTS,
): Promise<void> {
  await recordOnTicketTimeline(context, action);
  await context.services.inbox.approval(
    context.record,
    FACTS[action],
    context.actor.system ? null : context.actor.id,
  );
}

async function recordOnTicketTimeline(
  { record, actor, services, now }: TransitionHookContext<ApprovalTypes>,
  action: string,
): Promise<void> {
  const item = await services.approvals.item(record.itemId);
  const amount = amountOf(record.amount);
  await services.timeline.ticket(record.ticketId, {
    at: now,
    actor,
    action,
    changes: [
      { field: 'approvalId', from: null, to: String(record.id) },
      { field: 'approvalNumber', from: null, to: record.number },
      { field: 'approvalItemKey', from: null, to: item?.key ?? null },
      { field: 'approvalItemName', from: null, to: item?.name ?? null },
      {
        field: 'amount',
        from: null,
        to: amount === null ? null : amount.toFixed(2),
      },
      // Who decides, named as they were then; on the submission only.
      ...(action === 'approvalSubmitted' && record.approverId
        ? [
            { field: 'approverId', from: null, to: record.approverId },
            {
              field: 'approverName',
              from: null,
              to: await services.approvals.personName(record.approverId),
            },
          ]
        : []),
    ],
  });
}

export const approvalLifecycle: Lifecycle<ApprovalTypes> =
  defineLifecycle<ApprovalTypes>({
    name: APPROVAL_LIFECYCLE,
    // The first version of the process: its key is its name. Each record names the definition that created it in
    // `lifecycleDefinition`, which no form or update writes.
    key: APPROVAL_LIFECYCLE,
    version: 1,
    collection: 'approvals',
    definitionField: 'lifecycleDefinition',
    initial: 'draft',
    // Until an administrator changes them, every item goes to the supervisors (the permission set the seeds create).
    parameters: Object.fromEntries(
      APPROVAL_ITEM_KEYS.map((key) => [key, DEFAULT_APPROVERS]),
    ) as unknown as ApprovalParameters,
    parameterConfiguration: { groups: [approvers] },
    states: [
      'draft',
      'pending',
      { name: 'approved', final: true },
      { name: 'rejected', final: true },
      // Withdrawn is the applicant's again, to change and submit once more.
      'withdrawn',
    ],
    transitions: {
      submit: {
        title: 'Submit',
        from: ['draft', 'withdrawn'],
        to: 'pending',
        guard: applicantOnly,
        // The draft must be complete; the approver is fixed now: the applicant's choice, which must be one of the item's
        // approvers when any are set, or else the one person they come to.
        set: async ({ record, services, parameters, now }) => {
          const problems: SubmitProblem[] = [];
          const item = await services.approvals.item(record.itemId);
          if (!item)
            problems.push({
              field: 'itemId',
              reason: 'ITEM_INVALID',
              message: 'The approval item does not exist.',
            });
          else if (!item.enabled)
            problems.push({
              field: 'itemId',
              reason: 'ITEM_DISABLED',
              message:
                'This approval item is no longer in use: choose another.',
            });
          if (!record.description || !String(record.description).trim())
            problems.push({
              field: 'description',
              reason: 'DESCRIPTION_REQUIRED',
              message: 'Describe what needs approving.',
            });
          const configured = item
            ? await services.approvals.configuredApprovers({
                itemKey: item.key,
                applicantId: record.applicantId,
                // The approvers the approval was created with: a change of the setting reaches new approvals only.
                selections:
                  (parameters as Partial<ApprovalParameters>)[
                    item.key as ApprovalItemKey
                  ] ?? [],
              })
            : [];
          const chosen =
            record.approverSource === 'manual' && record.approverId
              ? record.approverId
              : null;
          const choice: ApproverChoice | null = chosen
            ? { approverId: chosen, source: 'manual' }
            : configured.length === 1
              ? { approverId: configured[0], source: 'rule' }
              : null;
          if (!choice)
            problems.push({
              field: 'approverId',
              reason: 'APPROVER_REQUIRED',
              message: configured.length
                ? 'Choose one of the approvers set for this item.'
                : 'No approver is set for this item: choose one.',
            });
          else if (choice.approverId === record.applicantId)
            problems.push({
              field: 'approverId',
              reason: 'APPROVER_IS_APPLICANT',
              message: 'Nobody approves their own request.',
            });
          else if (
            !(await services.approvals.eligibleApprover(choice.approverId))
          )
            problems.push({
              field: 'approverId',
              reason: 'APPROVER_INVALID',
              message:
                'The approver does not exist, is disabled or is not a colleague.',
            });
          else if (configured.length && !configured.includes(choice.approverId))
            problems.push({
              field: 'approverId',
              reason: 'APPROVER_NOT_CONFIGURED',
              message: 'Choose one of the approvers set for this item.',
            });
          if (problems.length || !choice) throw new SubmitRefused(problems);
          return {
            approverId: choice.approverId,
            approverSource: choice.source,
            submittedAt: now,
            updatedAt: now,
          };
        },
        onTransition: (context) => recordOnTicket(context, 'approvalSubmitted'),
      },
      approve: {
        title: 'Approve',
        from: 'pending',
        to: 'approved',
        guard: approverOnly,
        validate: commentShape(false),
        set: ({ input, now }) => ({
          decidedAt: now,
          decisionComment: commentOf(input),
          updatedAt: now,
        }),
        onTransition: (context) => recordOnTicket(context, 'approvalApproved'),
      },
      reject: {
        title: 'Reject',
        from: 'pending',
        to: 'rejected',
        guard: approverOnly,
        validate: commentShape(true),
        set: ({ input, now }) => ({
          decidedAt: now,
          decisionComment: commentOf(input),
          updatedAt: now,
        }),
        onTransition: (context) => recordOnTicket(context, 'approvalRejected'),
      },
      withdraw: {
        title: 'Withdraw',
        from: 'pending',
        to: 'withdrawn',
        guard: applicantOnly,
        set: ({ now }) => ({ updatedAt: now }),
        onTransition: (context) => recordOnTicket(context, 'approvalWithdrawn'),
      },
    },
  });
