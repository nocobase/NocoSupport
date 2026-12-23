// The workflows' parameter groups as the definition page edits them (preset workflows design §4.1).

export interface ParameterGroup {
  readonly key: string;
  readonly title: string;
  readonly revision: number;
  readonly values: Readonly<Record<string, unknown>>;
}

export type FieldSpec =
  | { readonly key: string; readonly kind: 'switch' }
  | {
      readonly key: string;
      readonly kind: 'days';
      readonly min: number;
      readonly max: number;
    };

export interface GroupSpec {
  /** The group's anchor in the address (`#waiting-customer`), so a link leads to its settings. */
  readonly anchor: string;
  /** What the group does, over its settings. */
  readonly description: string;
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
export const GROUP_SPECS = {
  waitingCustomer: {
    anchor: 'waiting-customer',
    description: 'workflowPresets.waiting.description',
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
    description: 'workflowPresets.reopen.description',
    fields: [{ key: 'reopenWithinDays', kind: 'days', min: 1, max: 90 }],
  },
} as const satisfies Readonly<Record<string, GroupSpec>>;

export const GROUP_ORDER = ['waitingCustomer', 'reopening'] as const;

/** The id of a field's control, for focusing it from a link. */
export function parameterFieldId(group: string, field: string): string {
  return `workflow-param-${group}-${field}`;
}

/** The id of a group's heading. */
export function parameterHeadingId(group: string): string {
  return `workflow-param-${group}-heading`;
}
