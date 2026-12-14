import { createUuid, useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useRef, useState } from 'react';

import { DiscardScope } from '#components/discard-guard';
import { FeedbackForm } from '#components/feedback-form';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '#components/ui/input-group';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';

import { reasonOf, statusOf, violatedFields } from '../errors.js';
import { type ApproverChoice, ApproversField } from './approvers-field.js';
import { wholeNumber } from './numbers.js';
import {
  GROUP_SPECS,
  type GroupSpec,
  type ParameterGroup,
  parameterFieldId,
  parameterHeadingId,
} from './parameter-specs.js';

type Draft = Readonly<
  Record<string, string | boolean | readonly ApproverChoice[]>
>;

/** Reviewer selections as stored: each choice in a group of its own, so any one of them may decide. */
function choicesOf(value: unknown): ApproverChoice[] {
  return Array.isArray(value)
    ? (value as { type?: unknown; referenceId?: unknown }[]).map((item) => ({
        type: item.type === 'role' ? 'role' : 'user',
        referenceId:
          typeof item.referenceId === 'string' ? item.referenceId : '',
      }))
    : [];
}

/** A days field's text; the other kinds have none. */
const textOf = (value: Draft[string] | undefined): string =>
  typeof value === 'string' ? value : '';

const choiceList = (value: Draft[string] | undefined): ApproverChoice[] =>
  Array.isArray(value) ? [...(value as readonly ApproverChoice[])] : [];

function draftOf(group: ParameterGroup, spec: GroupSpec): Draft {
  return Object.fromEntries(
    spec.fields.map((field) => {
      const value = group.values[field.key];
      return [
        field.key,
        field.kind === 'switch'
          ? value === true
          : field.kind === 'reviewers'
            ? choicesOf(value)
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
        : field.kind === 'reviewers'
          ? choiceList(draft[field.key]).map((choice, index) => ({
              group: index + 1,
              ...choice,
            }))
          : wholeNumber(textOf(draft[field.key]));
  return values;
}

function sameDraft(a: Draft, b: Draft, spec: GroupSpec): boolean {
  return spec.fields.every((field) =>
    field.kind === 'switch'
      ? a[field.key] === b[field.key]
      : field.kind === 'reviewers'
        ? JSON.stringify(choiceList(a[field.key])) ===
          JSON.stringify(choiceList(b[field.key]))
        : wholeNumber(textOf(a[field.key])) ===
          wholeNumber(textOf(b[field.key])),
  );
}

type Problem =
  | 'changed'
  | 'unknown'
  | 'notSaved'
  | 'savedAfterAll'
  | 'session'
  | 'forbidden';

const GROUP_DESCRIPTION: Readonly<Record<string, string>> = {
  waitingCustomer: 'workflowPresets.waiting.description',
  reopening: 'workflowPresets.reopen.description',
  approvers: 'workflows.params.approversDescription',
};

/**
 * One parameter group in a dialog opened from the diagram, with its own form and Save (design §4.1): complete-group saves with the revision read
 * and a request id kept for retries of the same values (a resend replays, lifecycle.md §5); a 409 keeps the draft until
 * Load latest; an unknown outcome offers Save again and Check current values; a 403 turns the Card read-only, focus on its heading.
 */
export function ParameterGroupDialog({
  workflow,
  group,
  canUpdate,
  onSaved,
  onClose,
}: {
  readonly workflow: string;
  readonly group: ParameterGroup;
  readonly canUpdate: boolean;
  readonly onSaved: () => void;
  readonly onClose: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const spec = GROUP_SPECS[group.key];
  const [base, setBase] = useState(group);
  const [draft, setDraft] = useState<Draft>(() =>
    spec ? draftOf(group, spec) : {},
  );
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const [problem, setProblem] = useState<Problem>();
  const [latest, setLatest] = useState<ParameterGroup>();
  const [saving, setSaving] = useState(false);
  const requestRef = useRef<{ input: string; id: string } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const dirty = spec ? !sameDraft(draft, draftOf(base, spec), spec) : false;
  // The dialog's own discard scope: opened by the address's hash rather than as a route overlay, so no overlay asks
  // for it. Closing it is navigation (the hash cleared), as is browser back, so the scope's guard covers every way out.
  const scopeRef = useRef<HTMLDivElement>(null);
  // Saved: nothing is unsaved any more, also when Save again closes it outside the form's own submit.
  const savedRef = useRef(false);
  if (!spec) return null;
  const groupSpec = spec;

  const readOnly = !canUpdate || problem === 'forbidden';
  const title = t(`workflows.params.groups.${group.key}`);

  function focusField(key: string): void {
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

  async function save(): Promise<void> {
    const found = validate(draft);
    setErrors(found);
    const first = groupSpec.fields.find((field) => found[field.key]);
    if (first) {
      focusField(first.key);
      return;
    }
    const values = valuesOf(draft, groupSpec, base.values);
    const input = `${base.revision}:${JSON.stringify(values)}`;
    if (requestRef.current?.input !== input)
      requestRef.current = { input, id: createUuid() };
    setSaving(true);
    setProblem(undefined);
    try {
      const response = await api.request<{ data: ParameterGroup }>({
        path: `workflows/${encodeURIComponent(workflow)}/parameters/${encodeURIComponent(group.key)}`,
        method: 'PUT',
        json: {
          revision: base.revision,
          requestId: requestRef.current.id,
          values,
        },
      });
      requestRef.current = null;
      setBase(response.data);
      setDraft(draftOf(response.data, groupSpec));
      toaster.show({
        type: 'success',
        title: t('workflows.params.savedGroup', { group: title }),
      });
      savedRef.current = true;
      onSaved();
      onClose();
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      const status = statusOf(failure);
      if (reason === 'CONFIGURATION_CONFLICT') {
        const current = (
          failure as {
            payload?: { error?: { metadata?: { current?: ParameterGroup } } };
          }
        ).payload?.error?.metadata?.current;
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
        if (field) focusField(field.key);
      } else if (status === 401) setProblem('session');
      else if (status === 403) {
        setProblem('forbidden');
        requestAnimationFrame(() => headingRef.current?.focus());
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
      } else setProblem('unknown');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        // Not while a save runs, so a failed save still finds its input.
        if (!next && !saving) onClose();
      }}
    >
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle
            ref={headingRef}
            id={parameterHeadingId(group.key)}
            tabIndex={-1}
            className='outline-none'
          >
            {title}
          </DialogTitle>
          {/* What the preset does (T4.1); readers also learn why the fields are disabled. */}
          <DialogDescription>
            {GROUP_DESCRIPTION[group.key]
              ? t(GROUP_DESCRIPTION[group.key])
              : null}
            {readOnly ? ` ${t('workflows.params.readOnlyHint')}` : null}
          </DialogDescription>
        </DialogHeader>
        <div ref={scopeRef} className='contents'>
          <DiscardScope containerRef={scopeRef}>
            <FeedbackForm
              noValidate
              className='flex flex-col gap-6'
              // Compared as they would be saved, so "07" and "7" days are the same value.
              values={() =>
                savedRef.current
                  ? valuesOf(draftOf(base, groupSpec), groupSpec, {})
                  : valuesOf(draft, groupSpec, {})
              }
              savedValues={valuesOf(draftOf(base, groupSpec), groupSpec, {})}
              onSubmit={async () => {
                await save();
              }}
            >
              <FieldGroup>
                {problem === 'session' ? <SessionExpiredAlert /> : null}
                {problem === 'forbidden' ? (
                  <Alert variant='destructive'>
                    <AlertDescription>
                      {t('workflows.params.forbidden')}
                    </AlertDescription>
                  </Alert>
                ) : null}
                {problem === 'changed' ? (
                  <Alert variant='destructive'>
                    {/* The column is narrow: the button goes under the sentence. */}
                    <AlertDescription className='flex flex-col items-start gap-2'>
                      <span>{t('workflows.params.conflict')}</span>
                      <Button
                        type='button'
                        variant='outline'
                        size='sm'
                        onClick={() => {
                          const current = latest ?? base;
                          setBase(current);
                          setDraft(draftOf(current, groupSpec));
                          setProblem(undefined);
                          requestRef.current = null;
                          const first = groupSpec.fields[0];
                          if (first) focusField(first.key);
                        }}
                      >
                        {t('workflows.params.loadLatest')}
                      </Button>
                    </AlertDescription>
                  </Alert>
                ) : null}
                {problem === 'savedAfterAll' ? (
                  <Alert>
                    <AlertDescription>
                      {t('workflows.params.sameAsSaved')}
                    </AlertDescription>
                  </Alert>
                ) : null}
                {problem === 'unknown' || problem === 'notSaved' ? (
                  <Alert variant='destructive'>
                    <AlertDescription className='flex flex-col items-start gap-2'>
                      <span>
                        {problem === 'unknown'
                          ? t('workflows.params.unknown')
                          : t('workflows.params.notSavedYet')}
                      </span>
                      {problem === 'unknown' ? (
                        <span className='flex flex-wrap gap-2'>
                          <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            onClick={() => void save()}
                          >
                            {t('workflows.params.resave')}
                          </Button>
                          <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            onClick={() => void checkCurrent()}
                          >
                            {t('workflows.params.checkCurrent')}
                          </Button>
                        </span>
                      ) : null}
                    </AlertDescription>
                  </Alert>
                ) : null}
                {errors._ ? (
                  <p role='alert' className='text-sm text-destructive'>
                    {errors._}
                  </p>
                ) : null}
                {spec.fields.map((field) =>
                  field.kind === 'reviewers' ? (
                    <Field key={field.key}>
                      <FieldLabel
                        htmlFor={parameterFieldId(group.key, field.key)}
                      >
                        {t(`approvals.items.${field.key}`)}
                      </FieldLabel>
                      <ApproversField
                        id={parameterFieldId(group.key, field.key)}
                        value={choiceList(draft[field.key])}
                        readOnly={readOnly}
                        onChange={(next) => change(field.key, next)}
                      />
                    </Field>
                  ) : field.kind === 'switch' ? (
                    <Field key={field.key} orientation='horizontal'>
                      <Switch
                        id={parameterFieldId(group.key, field.key)}
                        checked={draft[field.key] === true}
                        disabled={readOnly}
                        onCheckedChange={(next: boolean) =>
                          change(field.key, next)
                        }
                      />
                      <FieldLabel
                        htmlFor={parameterFieldId(group.key, field.key)}
                      >
                        {t('workflows.params.enabled')}
                      </FieldLabel>
                    </Field>
                  ) : (
                    <Field
                      key={field.key}
                      data-invalid={errors[field.key] ? true : undefined}
                    >
                      <FieldLabel
                        htmlFor={parameterFieldId(group.key, field.key)}
                      >
                        {t(`workflows.params.${field.key}`)}
                      </FieldLabel>
                      <InputGroup className='sm:w-40'>
                        <InputGroupInput
                          id={parameterFieldId(group.key, field.key)}
                          inputMode='numeric'
                          value={textOf(draft[field.key])}
                          disabled={readOnly}
                          aria-invalid={errors[field.key] ? true : undefined}
                          onChange={(event) =>
                            change(field.key, event.target.value)
                          }
                          onBlur={(event) => {
                            const number = wholeNumber(event.target.value);
                            if (number !== null)
                              change(field.key, String(number));
                          }}
                        />
                        <InputGroupAddon align='inline-end'>
                          <InputGroupText>
                            {t('workflows.params.unit')}
                          </InputGroupText>
                        </InputGroupAddon>
                      </InputGroup>
                      {/* The dialog's description says what the group does; only what it leaves out goes here. */}
                      {field.key === 'reopenWithinDays' ? (
                        <FieldDescription>
                          {t('workflows.params.effective')}
                        </FieldDescription>
                      ) : null}
                      {errors[field.key] ? (
                        <FieldError>{errors[field.key]}</FieldError>
                      ) : null}
                    </Field>
                  ),
                )}
                {spec.note ? (
                  <p className='text-sm text-muted-foreground'>
                    {t(spec.note)}
                  </p>
                ) : null}
              </FieldGroup>
              {readOnly ? null : (
                <DialogFooter>
                  <Button
                    type='submit'
                    disabled={saving || !dirty || problem === 'changed'}
                    focusableWhenDisabled
                  >
                    {saving ? <Spinner data-icon='inline-start' /> : null}
                    {saving ? t('actions.saving') : t('actions.save')}
                  </Button>
                </DialogFooter>
              )}
            </FeedbackForm>
          </DiscardScope>
        </div>
      </DialogContent>
    </Dialog>
  );
}
