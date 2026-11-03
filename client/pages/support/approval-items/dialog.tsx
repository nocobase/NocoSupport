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
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';
import { FIELD_GRID } from '#components/form-grid';
import { useListData } from '#hooks/use-list-data';

import { useApprovalFormat } from '../approvals/format.js';
import type { ApprovalItem } from '../approvals/types.js';
import { changedRecord, reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { NameInput } from '../name-input.js';
import { APPROVAL_ITEM_NAME_MAX, nameLimit, nameWidth } from '../name-width.js';
import { RequiredMark } from '../required-mark.js';
import { FormSkeleton } from '../skeletons.js';
import { DiscardDialog } from '../tickets/discard-dialog.js';
import { useDiscardGuard } from '../tickets/use-discard-guard.js';
import type { ListOutletContext } from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { usePendingOutcome } from '../use-pending-outcome.js';

const FORM_ID = 'approval-item-form';
type State = 'loading' | 'ready' | 'gone' | 'failed';

interface ItemInput {
  /** Null: a built-in back to its translated name. */
  readonly name: string | null;
  readonly sort: number;
  readonly version?: number;
}

/**
 * Routes `new` and `:itemId/edit` under Approval items (design §3.9): a name and an order. A built-in's name may be left
 * empty to use the system name. The edit form starts from the item as the server has it now (T3.8), read from the
 * list (there is no single-item read).
 */
export default function ApprovalItemDialogPage(): ReactElement {
  const { t } = useTranslation();
  const { itemId } = useParams();
  const [submitting, setSubmitting] = useState(false);
  const [state, setState] = useState<State>(itemId ? 'loading' : 'ready');
  const [blocked, setBlocked] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const savedRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  return (
    <RouteDialog
      title={
        itemId ? t('approvalItems.editTitle') : t('approvalItems.newTitle')
      }
      className='sm:max-w-md'
      beforeClose={guard.beforeClose}
      footer={
        <Footer
          creating={!itemId}
          state={state}
          submitting={submitting}
          blocked={blocked}
        />
      }
    >
      <ItemForm
        key={itemId ?? 'new'}
        itemId={itemId}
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

function ItemForm({
  itemId,
  onState,
  onBlocked,
  onSubmittingChange,
  onDirtyChange,
  onDone,
}: {
  readonly itemId: string | undefined;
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
  const outcome = usePendingOutcome<ItemInput>(
    `${session?.user.id}:support:${FORM_ID}:${itemId ?? 'new'}`,
  );
  const request = useListData<{ data: ApprovalItem[] }>('approvalItems', {
    active: Boolean(itemId),
  });
  const loaded = itemId
    ? request.data?.data.find((item) => item.id === itemId)
    : undefined;
  const [base, setBase] = useState<ApprovalItem>();
  const [name, setName] = useState('');
  const [sort, setSort] = useState('0');
  const [errors, setErrors] = useState<{
    name?: string;
    sort?: string;
    root?: string;
  }>({});
  const [checking, setChecking] = useState(false);
  const [changed, setChanged] = useState<ApprovalItem>();
  const [gone, setGone] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  if (loaded && !base) {
    setBase(loaded);
    setName(loaded.name ?? '');
    setSort(String(loaded.sort));
  }
  const missing =
    gone || (!!itemId && request.data !== undefined && !loaded && !base);
  useEffect(() => {
    if (missing) reload();
  }, [missing, reload]);
  useEffect(() => {
    onState(
      !itemId
        ? 'ready'
        : missing
          ? 'gone'
          : request.error && !base
            ? 'failed'
            : base
              ? 'ready'
              : 'loading',
    );
  }, [itemId, missing, request.error, base, onState]);
  useEffect(() => {
    onBlocked(changed !== undefined);
  }, [changed, onBlocked]);
  onDirtyChange(
    name !== (base?.name ?? '') || sort !== String(base?.sort ?? 0),
  );
  const builtIn = base?.builtIn === true;

  function problems(nextName: string, nextSort: string) {
    return {
      name:
        !nextName.trim() && !builtIn
          ? t('approvalItems.form.nameRequired')
          : nameWidth(nextName.trim()) > APPROVAL_ITEM_NAME_MAX
            ? t('support.nameTooLong', nameLimit(APPROVAL_ITEM_NAME_MAX))
            : undefined,
      sort: /^-?\d+$/u.test(nextSort.trim())
        ? undefined
        : t('approvalItems.form.sortInvalid'),
    };
  }

  async function submit(again?: ItemInput): Promise<void> {
    if (!again) {
      const found = problems(name, sort);
      if (found.name || found.sort) {
        setErrors(found);
        setChecking(true);
        if (found.name) nameRef.current?.focus();
        else document.getElementById(`${FORM_ID}-sort`)?.focus();
        return;
      }
    }
    const input: ItemInput = again ?? {
      name: name.trim() || null,
      sort: Number(sort.trim()),
      ...(base ? { version: base.version } : {}),
    };
    setErrors({});
    onSubmittingChange(true);
    try {
      const result = await outcome.run(input, (key) =>
        base
          ? api.request<{ data: ApprovalItem }>({
              path: `approvalItems/${encodeURIComponent(base.id)}`,
              method: 'PATCH',
              json: input,
            })
          : api.request<{ data: ApprovalItem }>({
              path: 'approvalItems',
              method: 'POST',
              headers: { 'Idempotency-Key': key },
              json: { name: input.name ?? '', sort: input.sort },
            }),
      );
      if (!result) return;
      finish(result.data);
    } catch (error: unknown) {
      const latest = changedRecord<ApprovalItem>(error);
      const reason = reasonOf(error);
      if (reason === 'ITEM_NAME_TAKEN') {
        setChecking(true);
        setErrors({ name: t('approvalItems.form.nameTaken') });
        nameRef.current?.focus();
      } else if (latest) setChanged(latest);
      else if (statusOf(error) === 404) setGone(true);
      else if (statusOf(error) === 403)
        setErrors({ root: t('support.saveError.forbidden') });
      else if (statusOf(error) !== undefined && statusOf(error)! < 500)
        setErrors({ root: t('supportEdit.saveFailed') });
      // A 5xx or a lost answer: the unknown-outcome panel explains it.
    } finally {
      onSubmittingChange(false);
    }
  }

  function finish(saved: ApprovalItem): void {
    const label = format.itemName(saved);
    toaster.show({
      type: 'success',
      title: base
        ? t('approvalItems.saved', { name: label })
        : t('approvalItems.created', { name: label }),
    });
    onDone();
    reload();
    void close();
  }

  if (itemId && (missing || (request.error && !base)))
    return (
      <LoadError
        error={missing ? undefined : request.error}
        notFound={missing}
        onRetry={request.reload}
      />
    );
  if (itemId && !base) return <FormSkeleton fields={2} />;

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
                  setBase(changed);
                  setName(changed.name ?? '');
                  setSort(String(changed.sort));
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
        <Field data-invalid={errors.name ? true : undefined}>
          <FieldLabel htmlFor={`${FORM_ID}-name`}>
            {t('approvalItems.fields.name')}
            {builtIn ? null : <RequiredMark />}
          </FieldLabel>
          <NameInput
            ref={nameRef}
            id={`${FORM_ID}-name`}
            max={APPROVAL_ITEM_NAME_MAX}
            value={name}
            autoComplete='off'
            placeholder={
              builtIn && base
                ? format.itemName({ ...base, name: null })
                : undefined
            }
            aria-invalid={errors.name ? true : undefined}
            onChange={(event) => {
              setName(event.target.value);
              if (checking)
                setErrors((current) => ({
                  ...current,
                  name: problems(event.target.value, sort).name,
                }));
            }}
          />
          {builtIn ? (
            <FieldDescription>
              {t('approvalItems.builtInNameHint')}
            </FieldDescription>
          ) : null}
          {errors.name ? <FieldError>{errors.name}</FieldError> : null}
        </Field>
        <Field data-invalid={errors.sort ? true : undefined}>
          <FieldLabel htmlFor={`${FORM_ID}-sort`}>
            {t('approvalItems.fields.sort')}
          </FieldLabel>
          <Input
            id={`${FORM_ID}-sort`}
            inputMode='numeric'
            autoComplete='off'
            value={sort}
            aria-invalid={errors.sort ? true : undefined}
            onChange={(event) => {
              setSort(event.target.value);
              if (checking)
                setErrors((current) => ({
                  ...current,
                  sort: problems(name, event.target.value).sort,
                }));
            }}
          />
          <FieldDescription>{t('approvalItems.sortHint')}</FieldDescription>
          {errors.sort ? <FieldError>{errors.sort}</FieldError> : null}
        </Field>
      </FieldGroup>
    </form>
  );
}
