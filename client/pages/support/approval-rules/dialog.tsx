import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { useOutletContext, useParams } from 'react-router';

import { RouteDialog } from '#components/route-dialog';
import { Alert, AlertAction, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';
import { FIELD_GRID } from '#components/form-grid';
import { useListData } from '#hooks/use-list-data';

import {
  amountInput,
  parseAmount,
  useApprovalFormat,
} from '../approvals/format.js';
import type { ApprovalItem, ApprovalRule } from '../approvals/types.js';
import { changedRecord, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { personMark } from '../option-marks.js';
import { RemotePicker } from '../remote-picker.js';
import { RequiredMark } from '../required-mark.js';
import { FormSkeleton } from '../skeletons.js';
import { DiscardDialog } from '../tickets/discard-dialog.js';
import { SELECT_CONTENT } from '../tickets/filter-select.js';
import { useDiscardGuard } from '../tickets/use-discard-guard.js';
import type { ListOutletContext, Named } from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { usePendingOutcome } from '../use-pending-outcome.js';

const FORM_ID = 'approval-rule-form';
/** The Select's value for Any item (`itemId: null`). */
const ANY = '__any__';
type State = 'loading' | 'ready' | 'gone' | 'failed';

interface RuleInput {
  readonly itemId: string | null;
  readonly minAmount: string | null;
  readonly approverId: string;
  readonly version?: number;
}

/**
 * Routes `new` and `:ruleId/edit` under Approval rules (design §3.10): which item and from what amount, and who approves. A
 * `RouteDialog` at `sm:max-w-md` (three fields, §12). The approver picker lists the editor too: matching skips a rule
 * whose approver is the applicant. New rules go last; the list reorders them.
 */
export default function ApprovalRuleDialogPage(): ReactElement {
  const { t } = useTranslation();
  const { ruleId } = useParams();
  const [submitting, setSubmitting] = useState(false);
  const [state, setState] = useState<State>(ruleId ? 'loading' : 'ready');
  const [blocked, setBlocked] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const savedRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  return (
    <RouteDialog
      title={
        ruleId ? t('approvalRules.editTitle') : t('approvalRules.newTitle')
      }
      className='sm:max-w-md'
      beforeClose={guard.beforeClose}
      footer={
        <Footer
          creating={!ruleId}
          state={state}
          submitting={submitting}
          blocked={blocked}
        />
      }
    >
      <RuleForm
        key={ruleId ?? 'new'}
        ruleId={ruleId}
        onState={setState}
        onBlocked={setBlocked}
        onSubmittingChange={(value) => {
          submittingRef.current = value;
          setSubmitting(value);
        }}
        onDirtyChange={(dirty) => {
          dirtyRef.current = dirty && !savedRef.current;
        }}
        onDone={() => {
          savedRef.current = true;
          dirtyRef.current = false;
        }}
      />
      <DiscardDialog
        {...guard.dialog}
        title={t('supportEdit.discardTitle')}
        description={t('supportEdit.discardDescription')}
      />
    </RouteDialog>
  );
}

function Footer({
  creating,
  state,
  submitting,
  blocked,
}: {
  readonly creating: boolean;
  readonly state: State;
  readonly submitting: boolean;
  readonly blocked: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const { close, isClosing } = useRouteOverlay();
  if (state === 'gone')
    return (
      <Button
        type='button'
        variant='outline'
        disabled={isClosing}
        onClick={() => void close()}
      >
        {t('actions.close')}
      </Button>
    );
  return (
    <>
      <Button
        type='button'
        variant='outline'
        disabled={submitting}
        onClick={() => void close()}
      >
        {t('actions.cancel')}
      </Button>
      <Button
        type='submit'
        form={FORM_ID}
        disabled={state !== 'ready' || submitting || blocked}
        focusableWhenDisabled
      >
        {submitting ? <Spinner data-icon='inline-start' /> : null}
        {creating ? t('actions.create') : t('actions.save')}
      </Button>
    </>
  );
}

function RuleForm({
  ruleId,
  onState,
  onBlocked,
  onSubmittingChange,
  onDirtyChange,
  onDone,
}: {
  readonly ruleId: string | undefined;
  readonly onState: (state: State) => void;
  readonly onBlocked: (blocked: boolean) => void;
  readonly onSubmittingChange: (submitting: boolean) => void;
  readonly onDirtyChange: (dirty: boolean) => void;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useApprovalFormat();
  const { close } = useRouteOverlay();
  const { session } = useAuthentication();
  const { reload } = useOutletContext<ListOutletContext>();
  const outcome = usePendingOutcome<RuleInput>(
    `${session?.user.id}:support:${FORM_ID}:${ruleId ?? 'new'}`,
  );
  // The rules, for the one being edited and for a new one's place (it goes last).
  const request = useListData<{ data: ApprovalRule[] }>('approvalRules');
  const itemsRequest = useListData<{ data: ApprovalItem[] }>('approvalItems');
  const items = itemsRequest.data?.data;
  const loaded = ruleId
    ? request.data?.data.find((rule) => rule.id === ruleId)
    : undefined;
  const [base, setBase] = useState<ApprovalRule>();
  const [itemId, setItemId] = useState<string>(ANY);
  const [minAmount, setMinAmount] = useState('');
  const [approver, setApprover] = useState<Named | null>(null);
  const [errors, setErrors] = useState<{
    minAmount?: string;
    approver?: string;
    root?: string;
  }>({});
  const [checking, setChecking] = useState(false);
  const [changed, setChanged] = useState<ApprovalRule>();
  const [gone, setGone] = useState(false);

  const fill = (rule: ApprovalRule): void => {
    setBase(rule);
    setItemId(rule.itemId ?? ANY);
    setMinAmount(amountInput(rule.minAmount));
    setApprover(
      rule.approver.name
        ? { id: rule.approver.id, name: rule.approver.name }
        : null,
    );
  };
  if (loaded && !base) fill(loaded);
  const missing =
    gone || (!!ruleId && request.data !== undefined && !loaded && !base);
  useEffect(() => {
    if (missing) reload();
  }, [missing, reload]);
  useEffect(() => {
    onState(
      !ruleId
        ? 'ready'
        : missing
          ? 'gone'
          : request.error && !base
            ? 'failed'
            : base
              ? 'ready'
              : 'loading',
    );
  }, [ruleId, missing, request.error, base, onState]);
  useEffect(() => {
    onBlocked(changed !== undefined || !items);
  }, [changed, items, onBlocked]);
  onDirtyChange(
    itemId !== (base?.itemId ?? ANY) ||
      minAmount !== amountInput(base?.minAmount ?? null) ||
      approver?.id !== (base ? base.approverId : undefined),
  );

  function problems(next: {
    minAmount: string;
    approver: Named | null;
  }): typeof errors {
    return {
      minAmount:
        parseAmount(next.minAmount) === undefined
          ? t('approvalRules.form.amountInvalid')
          : undefined,
      approver: next.approver
        ? undefined
        : t('approvalRules.form.approverRequired'),
    };
  }

  async function submit(again?: RuleInput): Promise<void> {
    if (!again) {
      const found = problems({ minAmount, approver });
      if (found.minAmount || found.approver) {
        setErrors(found);
        setChecking(true);
        document
          .getElementById(
            found.minAmount ? `${FORM_ID}-amount` : `${FORM_ID}-approver`,
          )
          ?.focus();
        return;
      }
    }
    const input: RuleInput = again ?? {
      itemId: itemId === ANY ? null : itemId,
      minAmount: parseAmount(minAmount) ?? null,
      approverId: approver?.id ?? '',
      ...(base ? { version: base.version } : {}),
    };
    setErrors({});
    onSubmittingChange(true);
    try {
      const result = await outcome.run(input, (key) =>
        base
          ? api.request<{ data: ApprovalRule }>({
              path: `approvalRules/${encodeURIComponent(base.id)}`,
              method: 'PATCH',
              json: input,
            })
          : api.request<{ data: ApprovalRule }>({
              path: 'approvalRules',
              method: 'POST',
              headers: { 'Idempotency-Key': key },
              json: input,
            }),
      );
      if (!result) return;
      const rules = request.data?.data ?? [];
      const order = base
        ? rules.findIndex((rule) => rule.id === base.id) + 1
        : rules.length + 1;
      toaster.show({
        type: 'success',
        title: base
          ? t('approvalRules.saved', { order })
          : t('approvalRules.created', { order }),
      });
      onDone();
      reload();
      void close();
    } catch (error: unknown) {
      const latest = changedRecord<ApprovalRule>(error);
      const status = statusOf(error);
      if (latest) setChanged(latest);
      else if (status === 404) setGone(true);
      else if (status === 400) {
        setChecking(true);
        setErrors({ approver: t('approvals.form.approverInvalid') });
      } else if (status === 403)
        setErrors({ root: t('support.saveError.forbidden') });
      else if (status !== undefined && status < 500)
        setErrors({ root: t('supportEdit.saveFailed') });
    } finally {
      onSubmittingChange(false);
    }
  }

  if (ruleId && (missing || (request.error && !base)))
    return (
      <LoadError
        error={missing ? undefined : request.error}
        notFound={missing}
        onRetry={request.reload}
      />
    );
  if (ruleId && !base) return <FormSkeleton fields={3} />;

  const itemOptions = [
    { value: ANY, label: t('approvals.anyItem') },
    ...(items ?? []).map((item) => ({
      value: item.id,
      label: item.enabled
        ? format.itemName(item)
        : t('approvals.form.itemDisabledSuffix', {
            name: format.itemName(item),
          }),
    })),
  ];

  return (
    <form
      id={FORM_ID}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <FieldGroup className={FIELD_GRID}>
        <UnknownOutcome
          outcome={outcome}
          onResend={(input) => void submit(input)}
          check={async () => {
            reload();
            return 'unclear';
          }}
          onReleased={(result) => {
            if (result === 'committed') {
              onDone();
              void close();
            }
          }}
        />
        {changed ? (
          <Alert variant='destructive'>
            <AlertDescription>{t('supportEdit.changed')}</AlertDescription>
            <AlertAction>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => {
                  fill(changed);
                  setChanged(undefined);
                  setErrors({});
                }}
              >
                {t('supportEdit.loadLatest')}
              </Button>
            </AlertAction>
          </Alert>
        ) : errors.root && !outcome.unknown ? (
          <Alert variant='destructive'>
            <AlertDescription>{errors.root}</AlertDescription>
          </Alert>
        ) : null}
        <Field>
          <FieldLabel htmlFor={`${FORM_ID}-item`}>
            {t('approvalRules.fields.item')}
          </FieldLabel>
          <Select
            items={itemOptions}
            value={itemId}
            disabled={!items}
            onValueChange={(value: string | null) => setItemId(value ?? ANY)}
          >
            <SelectTrigger id={`${FORM_ID}-item`} className='w-full'>
              <SelectValue>
                {(value: string | null) =>
                  items ? (
                    itemOptions.find((option) => option.value === value)?.label
                  ) : (
                    <span className='text-muted-foreground'>
                      {t('approvals.form.itemsLoading')}
                    </span>
                  )
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent className={SELECT_CONTENT}>
              <SelectGroup>
                {itemOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {itemsRequest.error && !items ? (
            <span className='inline-flex flex-wrap items-center gap-2 text-sm text-destructive'>
              {t('approvals.form.itemsFailed')}
              <Button
                type='button'
                variant='link'
                size='sm'
                className='h-auto p-0'
                onClick={itemsRequest.reload}
              >
                {t('status.retry')}
              </Button>
            </span>
          ) : null}
        </Field>
        <Field data-invalid={errors.minAmount ? true : undefined}>
          <FieldLabel htmlFor={`${FORM_ID}-amount`}>
            {t('approvalRules.fields.minAmount')}
          </FieldLabel>
          <Input
            id={`${FORM_ID}-amount`}
            inputMode='decimal'
            autoComplete='off'
            value={minAmount}
            aria-invalid={errors.minAmount ? true : undefined}
            onChange={(event) => {
              setMinAmount(event.target.value);
              if (checking)
                setErrors((current) => ({
                  ...current,
                  minAmount: problems({
                    minAmount: event.target.value,
                    approver,
                  }).minAmount,
                }));
            }}
          />
          <FieldDescription>
            {t('approvalRules.minAmountHint')}
          </FieldDescription>
          {errors.minAmount ? (
            <FieldError>{errors.minAmount}</FieldError>
          ) : null}
        </Field>
        <Field data-invalid={errors.approver ? true : undefined}>
          <FieldLabel htmlFor={`${FORM_ID}-approver`}>
            {t('approvalRules.fields.approver')}
            <RequiredMark />
          </FieldLabel>
          <RemotePicker
            id={`${FORM_ID}-approver`}
            name='approver'
            path='approvalApprovers'
            mark={personMark}
            query={{ includeSelf: 'true' }}
            value={approver}
            onChange={(value) => {
              setApprover(value);
              if (checking)
                setErrors((current) => ({
                  ...current,
                  approver: problems({ minAmount, approver: value }).approver,
                }));
            }}
            invalid={Boolean(errors.approver)}
            placeholder={t('approvals.form.approverPlaceholder')}
          />
          {base ? null : (
            <FieldDescription>{t('approvalRules.orderHint')}</FieldDescription>
          )}
          {errors.approver ? <FieldError>{errors.approver}</FieldError> : null}
        </Field>
      </FieldGroup>
    </form>
  );
}
