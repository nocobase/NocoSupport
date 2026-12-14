import { useApiClient, useToaster } from '@nocobase/app-client';
import { usePageBreadcrumb } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { CheckIcon, XIcon } from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
  useResolvedPath,
} from 'react-router';
import { useSettingsHomeCrumb } from '../../settings/settings-crumb.js';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { FeedbackForm } from '#components/feedback-form';
import { RouteChildPage } from '#components/route-child-page';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import { Checkbox } from '#components/ui/checkbox';
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
  useComboboxAnchor,
} from '#components/ui/combobox';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { RadioGroup, RadioGroupItem } from '#components/ui/radio-group';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '#components/ui/toggle-group';
import { useListData } from '#hooks/use-list-data';

import { useSettingsLeave } from '../../settings/hooks.js';
import { changedRecord, reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { NameInput, NameLabel } from '../name-input.js';
import { nameLimit, nameWidth, RULE_NAME_MAX } from '../name-width.js';
import { personMark } from '../option-marks.js';
import { RemotePicker } from '../remote-picker.js';
import { RequiredMark } from '../required-mark.js';
import { FormSkeleton } from '../skeletons.js';
import { useTicketOptions } from '../tickets/options.js';
import type { Named } from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { recordedSince, usePendingOutcome } from '../use-pending-outcome.js';
import { useRuleFormat } from './format.js';
import type { AssignmentRulesOutletContext } from './index.js';
import {
  ASSIGNEES_MAX,
  ASSIGNMENT_STRATEGIES,
  type AssignmentRule,
  type AssignmentStrategy,
  RULE_PRIORITIES,
  type RulePriority,
  TICKET_SOURCES,
  type TicketSource,
} from './types.js';

const FORM_ID = 'assignment-rule-form';
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

interface RuleInput {
  readonly name: string;
  readonly serviceIds: readonly string[];
  readonly tagIds: readonly string[];
  readonly sources: readonly TicketSource[];
  readonly priorities: readonly RulePriority[];
  readonly timeWindow: {
    readonly weekdays: readonly number[];
    readonly from: string;
    readonly to: string;
    readonly timezone: string;
  } | null;
  readonly strategy: AssignmentStrategy;
  readonly assigneeIds: readonly string[];
  readonly enabled: boolean;
  readonly version?: number;
}

interface Draft {
  readonly name: string;
  readonly enabled: boolean;
  readonly serviceIds: readonly string[];
  readonly tagIds: readonly string[];
  readonly sources: readonly TicketSource[];
  readonly priorities: readonly RulePriority[];
  readonly windowOn: boolean;
  readonly weekdays: readonly string[];
  readonly from: string;
  readonly to: string;
  readonly timezone: string;
  readonly strategy: AssignmentStrategy;
  /** `enabled` false: kept in the rule, skipped when choosing (shown with a hint). */
  readonly assignees: readonly (Named & { readonly enabled?: boolean })[];
}

type Errors = Partial<
  Record<'name' | 'weekdays' | 'from' | 'to' | 'assignees' | 'root', string>
>;

function browserZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

function draftOf(rule: AssignmentRule | undefined): Draft {
  return {
    name: rule?.name ?? '',
    enabled: rule?.enabled ?? true,
    serviceIds: rule?.serviceIds ?? [],
    tagIds: rule?.tagIds ?? [],
    sources: rule?.sources ?? [],
    priorities: rule?.priorities ?? [],
    windowOn: Boolean(rule?.timeWindow),
    weekdays: (rule?.timeWindow?.weekdays ?? [1, 2, 3, 4, 5]).map(String),
    from: rule?.timeWindow?.from ?? '09:00',
    to: rule?.timeWindow?.to ?? '18:00',
    timezone: rule?.timeWindow?.timezone ?? browserZone(),
    strategy: rule?.strategy ?? 'fixed',
    assignees: (rule?.assignees ?? []).map((person) => ({
      id: person.id,
      name: person.name ?? '—',
      enabled: person.enabled,
    })),
  };
}

function inputOf(draft: Draft, version?: number): RuleInput {
  return {
    name: draft.name.trim(),
    serviceIds: draft.serviceIds,
    tagIds: draft.tagIds,
    sources: draft.sources,
    priorities: draft.priorities,
    timeWindow: draft.windowOn
      ? {
          weekdays: draft.weekdays.map(Number).sort((a, b) => a - b),
          from: draft.from,
          to: draft.to,
          timezone: draft.timezone,
        }
      : null,
    strategy: draft.strategy,
    assigneeIds: draft.assignees.map((person) => person.id),
    enabled: draft.enabled,
    ...(version === undefined ? {} : { version }),
  };
}

function sameRule(rule: AssignmentRule, input: RuleInput): boolean {
  const mine = inputOf(draftOf(rule));
  const { version: _ignored, ...rest } = input;
  return JSON.stringify(mine) === JSON.stringify({ ...rest });
}

/**
 * Routes `new` and `:ruleId/edit` under Assignment rules (preset workflows design §5.2): a rule's editor as a page covering the
 * list (T3.1: about a dozen controls in three groups). One Create / Save at the bottom; the shared unknown-outcome panel
 * for a lost answer; a 409 keeps the draft until Load latest; leaving with changes asks first.
 */
export default function AssignmentRuleEditorPage(): ReactElement {
  const { ruleId } = useParams();
  return <Editor key={ruleId ?? 'new'} ruleId={ruleId} />;
}

function Editor({
  ruleId,
}: {
  readonly ruleId: string | undefined;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useAuthentication();
  const { reload, focusRule } =
    useOutletContext<AssignmentRulesOutletContext>();
  const list = useListData<{ data: AssignmentRule[] }>('assignmentRules', {
    active: Boolean(ruleId),
  });
  const loaded = ruleId
    ? list.data?.data.find((rule) => rule.id === ruleId)
    : undefined;
  const [base, setBase] = useState<AssignmentRule>();
  const [draft, setDraft] = useState<Draft>(() => draftOf(undefined));
  const [errors, setErrors] = useState<Errors>({});
  const [checking, setChecking] = useState(false);
  const [changed, setChanged] = useState<AssignmentRule>();
  const [problem, setProblem] = useState<'session' | 'forbidden'>();
  const [submitting, setSubmitting] = useState(false);
  const [kept, setKept] = useState<string>();
  const [gone, setGone] = useState(false);
  const outcome = usePendingOutcome<RuleInput>(
    `${session?.user.id}:support:${FORM_ID}:${ruleId ?? 'new'}`,
  );
  if (loaded && !base) {
    setBase(loaded);
    setDraft(draftOf(loaded));
  }
  const missing =
    gone || (Boolean(ruleId) && list.data !== undefined && !loaded && !base);
  // An absolute link: the trail is rendered by the layout, where '..' would resolve against the shell's route.
  const listPath = useResolvedPath(ruleId ? '../..' : '..', {
    relative: 'path',
  }).pathname;
  const settingsCrumb = useSettingsHomeCrumb();
  usePageBreadcrumb(
    base
      ? [
          settingsCrumb,
          { label: t('assignmentRules.title'), to: listPath },
          { label: base.name },
        ]
      : null,
  );

  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(base));
  // Every way out — Cancel, the shell's trail and sidebar, browser back, reload — asks while the draft has changes and
  // waits while a save is in flight (the settings forms' leave guard, `useSettingsLeave`).
  const leaveGuard = useSettingsLeave(dirty, submitting, undefined, {
    title: t('supportEdit.discardTitle'),
    description: t('supportEdit.discardDescription'),
    confirmLabel: t('supportEdit.discard'),
    cancelLabel: t('supportEdit.keepEditing'),
  });
  const leave = useCallback(() => {
    void navigate(
      { pathname: ruleId ? '../..' : '..', search: location.search },
      { relative: 'path', replace: true },
    );
  }, [location.search, navigate, ruleId]);
  /** Leaves without asking: after a save, or when the rule is gone. */
  const leaveNow = useCallback(() => {
    leaveGuard.allow();
    leave();
  }, [leave, leaveGuard]);

  // Opening the page: Name for a new rule, the heading once an existing rule has loaded (design §10).
  const focusedRef = useRef(false);
  useEffect(() => {
    if (focusedRef.current || (ruleId && !base)) return;
    focusedRef.current = true;
    requestAnimationFrame(() =>
      document
        .getElementById(ruleId ? `${FORM_ID}-heading` : `${FORM_ID}-name`)
        ?.focus(),
    );
  }, [base, ruleId]);

  const problems = useCallback(
    (value: Draft): Errors => {
      const found: Errors = {};
      const name = value.name.trim();
      if (!name) found.name = t('assignmentRules.form.nameRequired');
      else if (nameWidth(name) > RULE_NAME_MAX)
        found.name = t('support.nameTooLong', nameLimit(RULE_NAME_MAX));
      if (value.assignees.length === 0)
        found.assignees = t('assignmentRules.form.peopleRequired');
      else if (value.assignees.length > ASSIGNEES_MAX)
        found.assignees = t('assignmentRules.form.tooMany');
      if (value.windowOn) {
        if (value.weekdays.length === 0)
          found.weekdays = t('assignmentRules.form.weekdayRequired');
        if (!value.from) found.from = t('assignmentRules.form.timeRequired');
        if (!value.to) found.to = t('assignmentRules.form.timeRequired');
        else if (value.from && value.from === value.to)
          found.to = t('assignmentRules.form.sameTime');
      }
      return found;
    },
    [t],
  );

  function change(next: Partial<Draft>): void {
    const updated = { ...draft, ...next };
    setDraft(updated);
    if (checking) setErrors(problems(updated));
  }

  /** The people picker, or (with One person and the person chosen, where the picker is hidden) the first remove button. */
  function focusPeople(): void {
    (
      document.getElementById(`${FORM_ID}-assignees`) ??
      document.querySelector<HTMLElement>(`#${FORM_ID}-people button`)
    )?.focus();
  }

  function focusFirst(found: Errors): void {
    const order: (keyof Errors)[] = [
      'name',
      'weekdays',
      'from',
      'to',
      'assignees',
    ];
    const first = order.find((key) => found[key]);
    if (!first) return;
    if (first === 'assignees') return focusPeople();
    const target = document.getElementById(`${FORM_ID}-${first}`);
    // The Date group is not focusable itself: its first day button is.
    (first === 'weekdays'
      ? target?.querySelector<HTMLElement>('button')
      : target
    )?.focus();
  }

  async function submit(again?: RuleInput): Promise<void> {
    if (submitting) return;
    if (!again) {
      const found = problems(draft);
      if (Object.keys(found).length > 0) {
        setChecking(true);
        setErrors(found);
        focusFirst(found);
        return;
      }
    }
    const input = again ?? inputOf(draft, base?.version);
    setErrors({});
    setProblem(undefined);
    setSubmitting(true);
    try {
      const result = await outcome.run(input, (key) =>
        base
          ? api.request<{ data: AssignmentRule }>({
              path: `assignmentRules/${encodeURIComponent(base.id)}`,
              method: 'PATCH',
              json: input,
            })
          : api.request<{ data: AssignmentRule }>({
              path: 'assignmentRules',
              method: 'POST',
              headers: { 'Idempotency-Key': key },
              json: input,
            }),
      );
      if (!result) return;
      finish(result.data);
    } catch (error: unknown) {
      const latest = changedRecord<AssignmentRule>(error);
      const reason = reasonOf(error);
      const status = statusOf(error);
      if (reason === 'RULE_NAME_TAKEN') {
        setChecking(true);
        setErrors({ name: t('assignmentRules.form.nameTaken') });
        document.getElementById(`${FORM_ID}-name`)?.focus();
      } else if (latest) setChanged(latest);
      else if (
        reason === 'ASSIGNEE_INVALID' ||
        reason === 'ASSIGNEES_INVALID'
      ) {
        setErrors({ assignees: t('assignmentRules.form.peopleInvalid') });
        focusPeople();
      } else if (reason === 'SERVICE_INVALID' || reason === 'TAG_INVALID')
        setErrors({ root: t('assignmentRules.form.optionsChanged') });
      else if (status === 404) {
        // Deleted meanwhile: the same "gone" state as opening a deleted rule, with Back to assignment rules (no retrying a save).
        setGone(true);
        reload();
      } else if (status === 401) setProblem('session');
      else if (status === 403) {
        setProblem('forbidden');
        requestAnimationFrame(() =>
          document.getElementById(`${FORM_ID}-heading`)?.focus(),
        );
      } else if (status !== undefined && status < 500)
        setErrors({ root: t('supportEdit.saveFailed') });
      // A 5xx or a lost answer: the unknown-outcome panel explains it.
    } finally {
      setSubmitting(false);
    }
  }

  function finish(saved: AssignmentRule): void {
    toaster.show({
      type: 'success',
      title: base
        ? t('assignmentRules.saved', { name: saved.name })
        : t('assignmentRules.created', { name: saved.name }),
    });
    setBase(saved);
    setDraft(draftOf(saved));
    focusRule(saved.id);
    leaveNow();
  }

  /** Whether a lost save landed: a create by a rule of this name since the attempt; an edit by the rule as sent. */
  async function check(
    original: Parameters<
      Parameters<typeof UnknownOutcome<RuleInput>>[0]['check']
    >[0],
  ) {
    if (!original) return 'unclear' as const;
    const { data } = await api.request<{ data: AssignmentRule[] }>({
      path: 'assignmentRules',
    });
    if (base) {
      const current = data.find((rule) => rule.id === base.id);
      if (!current) return 'notFound' as const;
      if (sameRule(current, original.input)) {
        setBase(current);
        return 'found' as const;
      }
      setBase(current);
      return 'notFound' as const;
    }
    const found = data.find(
      (rule) =>
        rule.name.toLowerCase() === original.input.name.toLowerCase() &&
        recordedSince(rule.updatedAt, original),
    );
    return found ? ('found' as const) : ('notFound' as const);
  }

  const readOnly = problem === 'forbidden';
  let content: ReactNode;
  if (missing)
    content = (
      <LoadError
        error={undefined}
        notFound
        notFoundMessage={t('assignmentRules.gone')}
        onRetry={list.reload}
        notFoundAction={
          <Button variant='outline' size='sm' onClick={leaveNow}>
            {t('assignmentRules.backToList')}
          </Button>
        }
      />
    );
  else if (ruleId && list.error && !base)
    content = <LoadError error={list.error} onRetry={list.reload} />;
  else if (ruleId && !base) content = <FormSkeleton fields={8} />;
  else
    content = (
      // Its own question asks before leaving with changes (`useSettingsLeave`); the values say what those are.
      <FeedbackForm
        id={FORM_ID}
        noValidate
        className='flex flex-col gap-6'
        values={() => draft}
        savedValues={draftOf(base)}
        onSubmit={async () => {
          await submit();
        }}
      >
        <UnknownOutcome
          outcome={outcome}
          onResend={(input) => void submit(input)}
          check={check}
          onReleased={(result) => {
            // The shared panel already says the last submission went through (as the other forms do).
            if (result === 'committed') {
              reload();
              leaveNow();
            }
          }}
        />
        {problem === 'session' ? <SessionExpiredAlert /> : null}
        {problem === 'forbidden' ? (
          <Alert variant='destructive'>
            <AlertDescription>
              {t('assignmentRules.forbidden')}
            </AlertDescription>
          </Alert>
        ) : null}
        {changed ? (
          <Alert variant='destructive'>
            <AlertDescription className='flex flex-col items-start gap-2'>
              <span>{t('assignmentRules.changed')}</span>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => {
                  setBase(changed);
                  setDraft(draftOf(changed));
                  setChanged(undefined);
                  setErrors({});
                  document.getElementById(`${FORM_ID}-name`)?.focus();
                }}
              >
                {t('workflows.params.loadLatest')}
              </Button>
            </AlertDescription>
          </Alert>
        ) : errors.root && !outcome.unknown ? (
          <Alert variant='destructive'>
            <AlertDescription>{errors.root}</AlertDescription>
          </Alert>
        ) : null}
        <BasicsCard
          draft={draft}
          errors={errors}
          readOnly={readOnly}
          onChange={change}
        />
        <ConditionsCard
          kept={base}
          draft={draft}
          errors={errors}
          readOnly={readOnly}
          onChange={change}
        />
        <AssignCard
          draft={draft}
          errors={errors}
          readOnly={readOnly}
          kept={kept}
          onChange={(next) => {
            if (
              next.strategy === 'fixed' &&
              draft.strategy !== 'fixed' &&
              draft.assignees.length > 1
            ) {
              const first = draft.assignees[0];
              setKept(first?.name);
              change({ ...next, assignees: first ? [first] : [] });
              return;
            }
            if (next.strategy) setKept(undefined);
            change(next);
          }}
        />
        {readOnly ? null : (
          <div className='sticky bottom-0 -mx-1 flex justify-end gap-2 bg-background/95 px-1 py-3 backdrop-blur'>
            <Button
              type='button'
              variant='outline'
              disabled={submitting}
              onClick={leave}
            >
              {t('actions.cancel')}
            </Button>
            <Button
              type='submit'
              disabled={submitting || changed !== undefined}
              focusableWhenDisabled
            >
              {submitting ? <Spinner data-icon='inline-start' /> : null}
              {base
                ? submitting
                  ? t('actions.saving')
                  : t('actions.save')
                : submitting
                  ? t('assignmentRules.creating')
                  : t('assignmentRules.create')}
            </Button>
          </div>
        )}
      </FeedbackForm>
    );

  return (
    <RouteChildPage>
      <PageContainer>
        <div className='flex max-w-3xl flex-col gap-6'>
          <PageHeader
            title={
              <span
                id={`${FORM_ID}-heading`}
                tabIndex={-1}
                className='break-words outline-none'
              >
                {base
                  ? t('assignmentRules.editTitle', { name: base.name })
                  : t('assignmentRules.newTitle')}
              </span>
            }
          />
          {content}
        </div>
      </PageContainer>
      {leaveGuard.dialog}
    </RouteChildPage>
  );
}

interface PartProps {
  readonly draft: Draft;
  readonly errors: Errors;
  readonly readOnly: boolean;
  readonly onChange: (next: Partial<Draft>) => void;
}

function BasicsCard({
  draft,
  errors,
  readOnly,
  onChange,
}: PartProps): ReactElement {
  const { t } = useTranslation();
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t('assignmentRules.form.basics')}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <Field data-invalid={errors.name ? true : undefined}>
            <NameLabel
              htmlFor={`${FORM_ID}-name`}
              max={RULE_NAME_MAX}
              value={draft.name}
            >
              {t('assignmentRules.form.name')}
              <RequiredMark />
            </NameLabel>
            <NameInput
              id={`${FORM_ID}-name`}
              // Named for the form's feedback, which then puts focus on the first field it finds wrong, this one.
              data-field-path='name'
              max={RULE_NAME_MAX}
              value={draft.name}
              autoComplete='off'
              disabled={readOnly}
              placeholder={t('assignmentRules.form.namePlaceholder')}
              aria-invalid={errors.name ? true : undefined}
              onChange={(event) => onChange({ name: event.target.value })}
            />
            {errors.name ? <FieldError>{errors.name}</FieldError> : null}
          </Field>
          <Field orientation='horizontal'>
            <Switch
              id={`${FORM_ID}-enabled`}
              checked={draft.enabled}
              disabled={readOnly}
              onCheckedChange={(next: boolean) => onChange({ enabled: next })}
            />
            <FieldLabel htmlFor={`${FORM_ID}-enabled`}>
              {t('assignmentRules.form.enabled')}
            </FieldLabel>
          </Field>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}

/** A multiple choice among named options, as chips-free summary trigger with a searchable list. */
function MultiPick({
  id,
  label,
  options,
  value,
  placeholder,
  searchLabel,
  emptyText,
  disabled,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly options: readonly Named[];
  readonly value: readonly string[];
  readonly placeholder: string;
  readonly searchLabel: string;
  readonly emptyText: string;
  readonly disabled: boolean;
  readonly onChange: (next: string[]) => void;
}): ReactElement {
  const anchor = useComboboxAnchor();
  const names = useMemo(
    () => new Map(options.map((option) => [option.id, option.name])),
    [options],
  );
  // A multiple Combobox with chips (design §5.2): the chosen ones wrap as removable chips, typing filters the list.
  return (
    <Combobox
      items={options.map((option) => option.id)}
      itemToStringLabel={(key: string) => names.get(key) ?? key}
      multiple
      value={[...value]}
      disabled={disabled}
      onValueChange={(next) => onChange(Array.isArray(next) ? next : [])}
    >
      <ComboboxChips ref={anchor} className='w-full'>
        <ComboboxValue>
          {(values: string[]) => (
            <>
              {values.map((key) => (
                <ComboboxChip key={key} showRemove={!disabled}>
                  {names.get(key) ?? '—'}
                </ComboboxChip>
              ))}
              <ComboboxChipsInput
                id={id}
                aria-label={values.length ? searchLabel : label}
                placeholder={values.length ? undefined : placeholder}
                disabled={disabled}
              />
            </>
          )}
        </ComboboxValue>
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>{emptyText}</ComboboxEmpty>
        <ComboboxList>
          {(key: string) => (
            <ComboboxItem key={key} value={key}>
              {names.get(key) ?? key}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

function ConditionsCard({
  kept,
  draft,
  errors,
  readOnly,
  onChange,
}: PartProps & {
  /** The rule as saved: its disabled services and tags stay choosable (marked) so editing keeps them. */
  readonly kept: AssignmentRule | undefined;
}): ReactElement {
  const { t } = useTranslation();
  const format = useRuleFormat();
  const services = useListData<{ data: (Named & { enabled: boolean })[] }>(
    'ticketOptions/services',
  );
  const tagOptions = useTicketOptions();
  // `/ticketOptions/services` lists disabled services with `enabled: false` and `/ticketOptions` only enabled tags: a
  // disabled one is offered only when the saved rule already names it, with the name marked.
  const serviceChoices = useMemo(() => {
    const keptIds = new Set(kept?.serviceIds ?? []);
    return (services.data?.data ?? [])
      .filter((service) => service.enabled || keptIds.has(service.id))
      .map((service) =>
        service.enabled
          ? { id: service.id, name: service.name }
          : {
              id: service.id,
              name: t('assignmentRules.form.disabledOption', {
                name: service.name,
              }),
            },
      );
  }, [kept, services.data, t]);
  const tagChoices = useMemo(() => {
    const enabled = tagOptions.options?.tags ?? [];
    const known = new Set(enabled.map((tag) => tag.id));
    return [
      ...enabled,
      ...(kept?.tags ?? [])
        .filter((tag) => !known.has(tag.id))
        .map((tag) => ({
          id: tag.id,
          name: t('assignmentRules.form.disabledOption', { name: tag.name }),
        })),
    ];
  }, [kept, tagOptions.options, t]);
  const zones = useMemo(() => {
    try {
      return Intl.supportedValuesOf('timeZone');
    } catch {
      return ['UTC'];
    }
  }, []);
  const toggleIn = <T extends string>(
    list: readonly T[],
    item: T,
    on: boolean,
  ) => (on ? [...list, item] : list.filter((value) => value !== item));
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t('assignmentRules.form.conditions')}</h2>
        </CardTitle>
        <CardDescription>
          {t('assignmentRules.form.conditionsHint')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor={`${FORM_ID}-services`}>
              {t('assignmentRules.form.service')}
            </FieldLabel>
            <MultiPick
              id={`${FORM_ID}-services`}
              label={t('assignmentRules.form.service')}
              options={serviceChoices}
              value={draft.serviceIds}
              placeholder={t('assignmentRules.form.anyService')}
              searchLabel={t('assignmentRules.form.searchService')}
              emptyText={t('assignmentRules.form.noOption')}
              disabled={readOnly}
              onChange={(next) => onChange({ serviceIds: next })}
            />
            {services.error ? (
              <FieldDescription>
                {t('assignmentRules.form.optionsFailed')}
              </FieldDescription>
            ) : null}
          </Field>
          <Field>
            <FieldLabel htmlFor={`${FORM_ID}-tags`}>
              {t('assignmentRules.form.tags')}
            </FieldLabel>
            <MultiPick
              id={`${FORM_ID}-tags`}
              label={t('assignmentRules.form.tags')}
              options={tagChoices}
              value={draft.tagIds}
              placeholder={t('assignmentRules.form.anyTag')}
              searchLabel={t('assignmentRules.form.searchTag')}
              emptyText={t('assignmentRules.form.noOption')}
              disabled={readOnly}
              onChange={(next) => onChange({ tagIds: next })}
            />
            <FieldDescription>
              {t('assignmentRules.form.tagsHint')}
            </FieldDescription>
          </Field>
          <FieldSet>
            <FieldLegend variant='label'>
              {t('assignmentRules.form.source')}
            </FieldLegend>
            <div className='flex flex-wrap gap-4'>
              {TICKET_SOURCES.map((source) => (
                <Field key={source} orientation='horizontal' className='w-auto'>
                  <Checkbox
                    id={`${FORM_ID}-source-${source}`}
                    checked={draft.sources.includes(source)}
                    disabled={readOnly}
                    onCheckedChange={(on: boolean) =>
                      onChange({ sources: toggleIn(draft.sources, source, on) })
                    }
                  />
                  <FieldLabel
                    htmlFor={`${FORM_ID}-source-${source}`}
                    className='font-normal'
                  >
                    {t(`assignmentRules.source.${source}`)}
                  </FieldLabel>
                </Field>
              ))}
            </div>
          </FieldSet>
          <FieldSet>
            <FieldLegend variant='label'>
              {t('assignmentRules.form.priority')}
            </FieldLegend>
            <div className='flex flex-wrap gap-4'>
              {RULE_PRIORITIES.map((priority) => (
                <Field
                  key={priority}
                  orientation='horizontal'
                  className='w-auto'
                >
                  <Checkbox
                    id={`${FORM_ID}-priority-${priority}`}
                    checked={draft.priorities.includes(priority)}
                    disabled={readOnly}
                    onCheckedChange={(on: boolean) =>
                      onChange({
                        priorities: toggleIn(draft.priorities, priority, on),
                      })
                    }
                  />
                  <FieldLabel
                    htmlFor={`${FORM_ID}-priority-${priority}`}
                    className='font-normal'
                  >
                    {t(`services.priority.${priority}`)}
                  </FieldLabel>
                </Field>
              ))}
            </div>
          </FieldSet>
          <Field orientation='horizontal'>
            <Switch
              id={`${FORM_ID}-window`}
              checked={draft.windowOn}
              disabled={readOnly}
              onCheckedChange={(next: boolean) => onChange({ windowOn: next })}
            />
            <FieldLabel htmlFor={`${FORM_ID}-window`}>
              {t('assignmentRules.form.window')}
            </FieldLabel>
          </Field>
          {draft.windowOn ? (
            <div className='flex flex-col gap-4 rounded-lg border p-4'>
              <Field data-invalid={errors.weekdays ? true : undefined}>
                <FieldLabel id={`${FORM_ID}-weekdays-label`}>
                  {t('assignmentRules.form.weekdays')}
                </FieldLabel>
                <ToggleGroup
                  id={`${FORM_ID}-weekdays`}
                  aria-labelledby={`${FORM_ID}-weekdays-label`}
                  multiple
                  variant='outline'
                  size='sm'
                  spacing={1}
                  className='flex-wrap'
                  disabled={readOnly}
                  value={[...draft.weekdays]}
                  onValueChange={(next: string[]) =>
                    onChange({ weekdays: next })
                  }
                >
                  {WEEKDAYS.map((day) => (
                    <ToggleGroupItem
                      key={day}
                      value={String(day)}
                      // A chosen day reads at a glance in both themes (A2, F6): primary fill plus a check, not a tint.
                      className='aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90 aria-pressed:hover:text-primary-foreground'
                    >
                      <CheckIcon
                        aria-hidden
                        className='hidden group-aria-pressed/toggle:inline'
                      />
                      {format.weekday(day)}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                {errors.weekdays ? (
                  <FieldError>{errors.weekdays}</FieldError>
                ) : null}
              </Field>
              <div className='grid gap-4 sm:grid-cols-2'>
                <Field data-invalid={errors.from ? true : undefined}>
                  <FieldLabel htmlFor={`${FORM_ID}-from`}>
                    {t('assignmentRules.form.from')}
                  </FieldLabel>
                  <Input
                    id={`${FORM_ID}-from`}
                    type='time'
                    value={draft.from}
                    disabled={readOnly}
                    aria-invalid={errors.from ? true : undefined}
                    onChange={(event) => onChange({ from: event.target.value })}
                    // Only Name submits on Enter (design §5.2); a time field ignores it.
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.preventDefault();
                    }}
                  />
                  {errors.from ? <FieldError>{errors.from}</FieldError> : null}
                </Field>
                <Field data-invalid={errors.to ? true : undefined}>
                  <FieldLabel htmlFor={`${FORM_ID}-to`}>
                    {t('assignmentRules.form.to')}
                  </FieldLabel>
                  <Input
                    id={`${FORM_ID}-to`}
                    type='time'
                    value={draft.to}
                    disabled={readOnly}
                    aria-invalid={errors.to ? true : undefined}
                    onChange={(event) => onChange({ to: event.target.value })}
                    // Only Name submits on Enter (design §5.2); a time field ignores it.
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.preventDefault();
                    }}
                  />
                  {errors.to ? <FieldError>{errors.to}</FieldError> : null}
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor={`${FORM_ID}-timezone`}>
                  {t('assignmentRules.form.timezone')}
                </FieldLabel>
                <Combobox
                  items={zones}
                  value={draft.timezone}
                  disabled={readOnly}
                  onValueChange={(next) => {
                    if (typeof next === 'string') onChange({ timezone: next });
                  }}
                >
                  <ComboboxTrigger
                    id={`${FORM_ID}-timezone`}
                    disabled={readOnly}
                    render={
                      <Button
                        variant='outline'
                        className='w-full justify-between font-normal sm:w-72'
                      />
                    }
                  >
                    <span className='min-w-0 truncate'>{draft.timezone}</span>
                  </ComboboxTrigger>
                  <ComboboxContent>
                    <ComboboxInput
                      aria-label={t('assignmentRules.form.timezoneSearch')}
                      placeholder={t('assignmentRules.form.timezoneSearch')}
                      showTrigger={false}
                    />
                    <ComboboxEmpty>
                      {t('assignmentRules.form.timezoneNone')}
                    </ComboboxEmpty>
                    <ComboboxList>
                      {(zone: string) => (
                        <ComboboxItem key={zone} value={zone}>
                          {zone}
                        </ComboboxItem>
                      )}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
                <FieldDescription>
                  {t('assignmentRules.form.windowHint')}
                </FieldDescription>
              </Field>
            </div>
          ) : null}
        </FieldGroup>
      </CardContent>
    </Card>
  );
}

function AssignCard({
  draft,
  errors,
  readOnly,
  kept,
  onChange,
}: PartProps & { readonly kept: string | undefined }): ReactElement {
  const { t } = useTranslation();
  const single = draft.strategy === 'fixed';
  const removeButtonsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t('assignmentRules.form.assignTo')}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <FieldSet>
            <FieldLegend variant='label'>
              {t('assignmentRules.form.method')}
            </FieldLegend>
            <RadioGroup
              value={draft.strategy}
              disabled={readOnly}
              onValueChange={(next) =>
                onChange({ strategy: next as AssignmentStrategy })
              }
            >
              {/* Three choice cards (design §5.2). */}
              {ASSIGNMENT_STRATEGIES.map((strategy) => (
                <FieldLabel
                  key={strategy}
                  htmlFor={`${FORM_ID}-strategy-${strategy}`}
                >
                  <Field orientation='horizontal'>
                    <RadioGroupItem
                      value={strategy}
                      id={`${FORM_ID}-strategy-${strategy}`}
                    />
                    <FieldContent>
                      <FieldTitle className='font-normal'>
                        {t(`assignmentRules.strategyLabel.${strategy}`)}
                      </FieldTitle>
                    </FieldContent>
                  </Field>
                </FieldLabel>
              ))}
            </RadioGroup>
          </FieldSet>
          <Field data-invalid={errors.assignees ? true : undefined}>
            <FieldLabel htmlFor={`${FORM_ID}-assignees`}>
              {single
                ? t('assignmentRules.form.person')
                : t('assignmentRules.form.people')}
              <RequiredMark />
            </FieldLabel>
            {draft.assignees.length > 0 ? (
              <ol
                id={`${FORM_ID}-people`}
                className='flex flex-wrap gap-2'
                aria-label={t('assignmentRules.form.people')}
              >
                {draft.assignees.map((person, index) => (
                  <li
                    key={person.id}
                    className='inline-flex items-center gap-1 rounded-md border py-0.5 pr-0.5 pl-2 text-sm'
                  >
                    {single ? null : (
                      <span className='text-xs text-muted-foreground tabular-nums'>
                        {index + 1}.
                      </span>
                    )}
                    {person.name}
                    {person.enabled === false ? (
                      // Kept in the rule but skipped when choosing (design §5.2).
                      <span className='text-xs text-muted-foreground'>
                        {t('assignmentRules.form.disabledPersonHint')}
                      </span>
                    ) : null}
                    {readOnly ? null : (
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon-xs'
                        ref={(element) => {
                          if (element)
                            removeButtonsRef.current.set(person.id, element);
                          else removeButtonsRef.current.delete(person.id);
                        }}
                        aria-label={t('assignmentRules.form.remove', {
                          name: person.name,
                        })}
                        onClick={() => {
                          const rest = draft.assignees.filter(
                            (item) => item.id !== person.id,
                          );
                          onChange({ assignees: rest });
                          // Focus the next person's remove button, else the picker (A6).
                          const next = rest[index] ?? rest[index - 1];
                          requestAnimationFrame(() =>
                            (next
                              ? removeButtonsRef.current.get(next.id)
                              : document.getElementById(`${FORM_ID}-assignees`)
                            )?.focus(),
                          );
                        }}
                      >
                        <XIcon />
                      </Button>
                    )}
                  </li>
                ))}
              </ol>
            ) : null}
            {readOnly || (single && draft.assignees.length > 0) ? null : (
              <RemotePicker
                id={`${FORM_ID}-assignees`}
                name='assignees'
                path='assignmentCandidates'
                mark={personMark}
                value={null}
                invalid={Boolean(errors.assignees)}
                placeholder={t('assignmentRules.form.addPerson')}
                aria-label={t('assignmentRules.form.addPerson')}
                onChange={(value) => {
                  if (
                    !value ||
                    draft.assignees.some((item) => item.id === value.id)
                  )
                    return;
                  onChange({ assignees: [...draft.assignees, value] });
                }}
              />
            )}
            {kept ? (
              <FieldDescription>
                {t('assignmentRules.form.keptFirst', { name: kept })}
              </FieldDescription>
            ) : null}
            {errors.assignees ? (
              <FieldError>{errors.assignees}</FieldError>
            ) : null}
          </Field>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
