import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useCallback, useState } from 'react';

import { useListData } from '#hooks/use-list-data';

import { RemoteMultiPicker } from '../remote-picker.js';
import type { Named } from '../types.js';

/** One approver an item's setting names: a person, or everyone holding a role. */
export interface ApproverChoice {
  readonly type: 'user' | 'role';
  readonly referenceId: string;
}

/** What `GET approvalApproverOptions` answers. */
interface ApproverOptionRow {
  readonly id: string;
  readonly type: 'user' | 'role';
  readonly name: string | null;
  readonly title:
    string | { readonly key: string; readonly ns?: string } | null;
}

const keyOf = (choice: ApproverChoice): string =>
  `${choice.type}:${choice.referenceId}`;

function choiceOf(key: string): ApproverChoice {
  const at = key.indexOf(':');
  return {
    type: key.slice(0, at) === 'role' ? 'role' : 'user',
    referenceId: key.slice(at + 1),
  };
}

/**
 * The people and roles an approval item's approvers setting names, in one picker whose list has a group for each.
 * What is already chosen is named by one read of just those entries.
 */
export function ApproversField({
  id,
  value,
  onChange,
  readOnly,
}: {
  readonly id: string;
  readonly value: readonly ApproverChoice[];
  readonly onChange: (value: ApproverChoice[]) => void;
  readonly readOnly: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const toOption = useCallback(
    (row: ApproverOptionRow): Named => {
      if (row.type === 'user')
        return { id: row.id, name: row.name ?? row.id.slice(5) };
      const title =
        row.title === null
          ? row.id.slice(5)
          : typeof row.title === 'string'
            ? row.title
            : t(row.title.key, {
                ns: row.title.ns,
                defaultValue: row.title.key,
              });
      return { id: row.id, name: title };
    },
    [t],
  );
  // Named once from the stored choices; what is picked afterwards brings its own name.
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [initialKeys] = useState(() => value.map(keyOf));
  const known = useListData<{ data: ApproverOptionRow[] }>(
    initialKeys.length
      ? `approvalApproverOptions?ids=${encodeURIComponent(initialKeys.join(','))}`
      : '',
    { active: initialKeys.length > 0 },
  );
  const [picked, setPicked] = useState<ReadonlyMap<string, Named>>(
    () => new Map(),
  );
  const options = value.map((choice): Named => {
    const key = keyOf(choice);
    const row = known.data?.data.find((item) => item.id === key);
    return (
      picked.get(key) ??
      (row ? toOption(row) : { id: key, name: choice.referenceId })
    );
  });

  if (readOnly)
    return (
      <p id={id} className='text-sm'>
        {options.length
          ? options
              .map((option) => option.name)
              .join(t('workflows.tickets.flow.listSeparator'))
          : t('workflows.params.approversNone')}
      </p>
    );
  return (
    <RemoteMultiPicker
      id={id}
      path='approvalApproverOptions'
      value={options}
      toOption={toOption}
      // The endpoint answers roles first, then people.
      groupOf={(option) =>
        option.id.startsWith('role:')
          ? t('workflows.params.optionGroups.role')
          : t('workflows.params.optionGroups.user')
      }
      placeholder={t('workflows.params.approversPlaceholder')}
      onChange={(next) => {
        setPicked(
          (current) =>
            new Map([
              ...current,
              ...next.map((item) => [item.id, item] as const),
            ]),
        );
        onChange(next.map((item) => choiceOf(item.id)));
      }}
    />
  );
}
