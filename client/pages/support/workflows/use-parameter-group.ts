import { createUuid, useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useRef, useState } from 'react';

import { reasonOf, statusOf, violatedFields } from '../errors.js';
import { wholeNumber } from './numbers.js';
import {
  type GroupSpec,
  type ParameterGroup,
  parameterFieldId,
  parameterHeadingId,
} from './parameter-specs.js';

export type Draft = Readonly<Record<string, string | boolean>>;

/** A days field's text; the other kinds have none. */
export const textOf = (value: Draft[string] | undefined): string =>
  typeof value === 'string' ? value : '';

function draftOf(group: ParameterGroup, spec: GroupSpec): Draft {
  return Object.fromEntries(
    spec.fields.map((field) => {
      const value = group.values[field.key];
      return [
        field.key,
        field.kind === 'switch'
          ? value === true
          : typeof value === 'number'
            ? String(value)
            : '',
      ];
    }),
  );
}

function valuesOf(
  draft: Draft,
  spec: GroupSpec,
  base: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const values: Record<string, unknown> = { ...base };
  for (const field of spec.fields)
    values[field.key] =
      field.kind === 'switch'
        ? draft[field.key] === true
        : wholeNumber(textOf(draft[field.key]));
  return values;
}

function sameDraft(a: Draft, b: Draft, spec: GroupSpec): boolean {
  return spec.fields.every((field) =>
    field.kind === 'switch'
      ? a[field.key] === b[field.key]
      : wholeNumber(textOf(a[field.key])) === wholeNumber(textOf(b[field.key])),
  );
}

export type Problem =
  | 'changed'
  | 'unknown'
  | 'notSaved'
  | 'savedAfterAll'
  | 'session'
  | 'forbidden';

/** Whether two readings of a group hold the same settings, whatever revision each came with. */
const sameValues = (a: ParameterGroup, b: ParameterGroup, spec: GroupSpec) =>
  sameDraft(draftOf(a, spec), draftOf(b, spec), spec);

/** One group's draft and what may be done with it, for the card that shows it. */
export interface ParameterGroupState {
  readonly group: ParameterGroup;
  readonly spec: GroupSpec;
  readonly base: ParameterGroup;
  readonly draft: Draft;
  readonly dirty: boolean;
  readonly saving: boolean;
  readonly problem: Problem | undefined;
  readonly errors: Readonly<Record<string, string>>;
  /** The values as they would be saved, so "07" and "7" days are the same, and those saved. */
  readonly values: Readonly<Record<string, unknown>>;
  readonly savedValues: Readonly<Record<string, unknown>>;
  readonly change: (key: string, value: string | boolean) => void;
  /** Marks what is wrong with the draft and says which field is first, or null. */
  readonly check: () => string | null;
  readonly focus: (key: string) => void;
  /** The saved group, `'forbidden'`, or null for any other failure, which the state then tells. */
  readonly save: (
    from?: ParameterGroup,
  ) => Promise<ParameterGroup | 'forbidden' | null>;
  readonly checkCurrent: () => Promise<void>;
  readonly loadLatest: () => void;
  /** Back to what is saved. */
  readonly reset: () => void;
}

/**
 * One parameter group's editing (design §4.1): complete-group saves with the revision read and a request id kept for
 * retries of the same values (a resend replays, lifecycle.md §5); a 409 keeps the draft until Load latest; an unknown
 * outcome offers Save again and Check current values. The groups share one revision, so another group's save moves it:
 * that is no conflict for this one, which takes the new revision and keeps its input.
 */
export function useParameterGroup(
  workflow: string,
  group: ParameterGroup,
  groupSpec: GroupSpec,
  onSaved: () => void,
): ParameterGroupState {
  const { t } = useTranslation();
  const api = useApiClient();
  const [base, setBase] = useState(group);
  const [draft, setDraft] = useState<Draft>(() => draftOf(group, groupSpec));
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const [problem, setProblem] = useState<Problem>();
  const [latest, setLatest] = useState<ParameterGroup>();
  const [saving, setSaving] = useState(false);
  const requestRef = useRef<{ input: string; id: string } | null>(null);
  const dirty = !sameDraft(draft, draftOf(base, groupSpec), groupSpec);
  // The page read the settings again: shown when nothing is being changed here, and otherwise only their new revision.
  const [seen, setSeen] = useState(group);
  if (seen !== group) {
    setSeen(group);
    if (group.revision > base.revision) {
      if (!dirty) {
        setBase(group);
        setDraft(draftOf(group, groupSpec));
      } else if (sameValues(group, base, groupSpec)) setBase(group);
    }
  }

  function focus(key: string): void {
    document.getElementById(parameterFieldId(group.key, key))?.focus();
  }

  function validate(value: Draft): Record<string, string> {
    const found: Record<string, string> = {};
    for (const field of groupSpec.fields) {
      if (field.kind !== 'days') continue;
      const number = wholeNumber(textOf(value[field.key]));
      if (number === null || number < field.min || number > field.max)
        found[field.key] = t('workflows.params.daysRange', {
          min: field.min,
          max: field.max,
        });
    }
    if (Object.keys(found).length === 0 && groupSpec.validate) {
      const cross = groupSpec.validate(valuesOf(value, groupSpec, {}));
      if (cross) found[cross.field] = t(cross.message);
    }
    return found;
  }

  function change(key: string, value: Draft[string]): void {
    const next = { ...draft, [key]: value };
    setDraft(next);
    if (Object.keys(errors).length > 0) setErrors(validate(next));
  }

  function check(): string | null {
    const found = validate(draft);
    setErrors(found);
    return groupSpec.fields.find((field) => found[field.key])?.key ?? null;
  }

  async function checkCurrent(): Promise<void> {
    try {
      const { data } = await api.request<{
        data: { parameterGroups: readonly ParameterGroup[] };
      }>({ path: `workflows/${encodeURIComponent(workflow)}` });
      const current = data.parameterGroups.find(
        (item) => item.key === group.key,
      );
      if (!current) return;
      setBase(current);
      requestRef.current = null;
      // The answer replaces the unknown-outcome Alert in place (design §4.1): "Saved." or "Not saved yet…".
      if (sameDraft(draftOf(current, groupSpec), draft, groupSpec)) {
        setProblem('savedAfterAll');
        onSaved();
      } else setProblem('notSaved');
    } catch {
      setProblem('unknown');
    }
  }

  async function save(
    from: ParameterGroup = base,
  ): Promise<ParameterGroup | 'forbidden' | null> {
    const values = valuesOf(draft, groupSpec, from.values);
    const input = `${from.revision}:${JSON.stringify(values)}`;
    if (requestRef.current?.input !== input)
      requestRef.current = { input, id: createUuid() };
    setSaving(true);
    setProblem(undefined);
    try {
      const response = await api.request<{ data: ParameterGroup }>({
        path: `workflows/${encodeURIComponent(workflow)}/parameters/${encodeURIComponent(group.key)}`,
        method: 'PUT',
        json: {
          revision: from.revision,
          requestId: requestRef.current.id,
          values,
        },
      });
      requestRef.current = null;
      setBase(response.data);
      setDraft(draftOf(response.data, groupSpec));
      return response.data;
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      const status = statusOf(failure);
      if (reason === 'CONFIGURATION_CONFLICT') {
        const current = (
          failure as {
            payload?: { error?: { metadata?: { current?: ParameterGroup } } };
          }
        ).payload?.error?.metadata?.current;
        // Only another group of the same revision was saved: nothing here changed, so this save goes on from it.
        if (
          current &&
          current.revision > from.revision &&
          sameValues(current, from, groupSpec)
        ) {
          setBase(current);
          return await save(current);
        }
        setLatest(current);
        setProblem('changed');
      } else if (status === 400) {
        const named = violatedFields(failure);
        const field = groupSpec.fields.find((item) =>
          named.some((name) => name.includes(item.key)),
        );
        setErrors(
          field
            ? { [field.key]: t('workflows.params.invalidValues') }
            : { _: t('workflows.params.invalidValues') },
        );
        if (field) focus(field.key);
      } else if (status === 401) setProblem('session');
      else if (status === 403) {
        setProblem('forbidden');
        requestAnimationFrame(() =>
          document.getElementById(parameterHeadingId(group.key))?.focus(),
        );
        // Read-only from now on: show what is stored rather than the draft that could not be saved (design §4.1).
        void api
          .request<{ data: { parameterGroups: readonly ParameterGroup[] } }>({
            path: `workflows/${encodeURIComponent(workflow)}`,
          })
          .then(({ data }) => {
            const current = data.parameterGroups.find(
              (item) => item.key === group.key,
            );
            if (!current) return;
            setBase(current);
            setDraft(draftOf(current, groupSpec));
            setErrors({});
          })
          .catch(() => undefined);
        return 'forbidden';
      } else setProblem('unknown');
      return null;
    } finally {
      setSaving(false);
    }
  }

  return {
    group,
    spec: groupSpec,
    base,
    draft,
    dirty,
    saving,
    problem,
    errors,
    values: valuesOf(draft, groupSpec, {}),
    savedValues: valuesOf(draftOf(base, groupSpec), groupSpec, {}),
    change,
    check,
    focus,
    save,
    checkCurrent,
    loadLatest: () => {
      const current = latest ?? base;
      setBase(current);
      setDraft(draftOf(current, groupSpec));
      setProblem(undefined);
      requestRef.current = null;
      const first = groupSpec.fields[0];
      if (first) focus(first.key);
    },
    reset: () => {
      setDraft(draftOf(base, groupSpec));
      setErrors({});
    },
  };
}
