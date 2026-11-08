// The workflows' parameter groups as the definition page edits them (preset workflows design §4.1).

export interface ParameterGroup {
  readonly key: string;
  readonly title: string;
  readonly revision: number;
  readonly values: Readonly<Record<string, unknown>>;
}

export type FieldSpec =
  | { readonly key: string; readonly kind: 'switch' }
  /** An approval item's approvers: people and roles, its key the item's. */
  | { readonly key: string; readonly kind: 'reviewers' }
  | {
      readonly key: string;
      readonly kind: 'days';
      readonly min: number;
      readonly max: number;
    };

export interface GroupSpec {
  /** The dialog's anchor in the address (`#waiting-customer`), so a link or a refresh opens it. */
  readonly anchor: string;
  readonly fields: readonly FieldSpec[];
  /** A cross-field rule: the field it marks and the key of its message. */
  readonly validate?: (
    values: Readonly<Record<string, unknown>>,
  ) => { readonly field: string; readonly message: string } | null;
  /** The muted note under the fields. */
  readonly note?: string;
}

/**
 * The workflows' parameter groups, in the page's order (preset workflows design §4.1). A group the server declares
 * that is not listed here is not shown.
 */
export const GROUP_SPECS: Readonly<Record<string, GroupSpec>> = {
  waitingCustomer: {
    anchor: 'waiting-customer',
    fields: [
      { key: 'waitingCustomerEnabled', kind: 'switch' },
      { key: 'remindAfterDays', kind: 'days', min: 1, max: 60 },
      { key: 'closeAfterDays', kind: 'days', min: 2, max: 90 },
    ],
    validate: (values) =>
      Number(values.closeAfterDays) <= Number(values.remindAfterDays)
        ? {
            field: 'closeAfterDays',
            message: 'workflows.params.closeAfterRemind',
          }
        : null,
    note: 'workflows.params.waitingTiming',
  },
  reopening: {
    anchor: 'reopening',
    fields: [{ key: 'reopenWithinDays', kind: 'days', min: 1, max: 90 }],
  },
  // The approval workflow's: each item's approvers, the item keys fixed in code (server/lifecycles/approvals.ts).
  approvers: {
    anchor: 'approvers',
    fields: [
      { key: 'refund', kind: 'reviewers' },
      { key: 'discount', kind: 'reviewers' },
      { key: 'extendService', kind: 'reviewers' },
      { key: 'outOfScope', kind: 'reviewers' },
      { key: 'other', kind: 'reviewers' },
    ],
  },
};

export const GROUP_ORDER = ['waitingCustomer', 'reopening', 'approvers'];

/** The id of a field's control, for focusing it from the diagram or a link. */
export function parameterFieldId(group: string, field: string): string {
  return `workflow-param-${group}-${field}`;
}

/** The id of a group Card's heading. */
export function parameterHeadingId(group: string): string {
  return `workflow-param-${group}-heading`;
}
