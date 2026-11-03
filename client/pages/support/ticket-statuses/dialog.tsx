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
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';
import { useListData } from '#hooks/use-list-data';

import { changedRecord, reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { NameInput } from '../name-input.js';
import { nameLimit, nameWidth, SUBSTATUS_NAME_MAX } from '../name-width.js';
import { RequiredMark } from '../required-mark.js';
import { FormSkeleton } from '../skeletons.js';
import { DiscardDialog } from '../tickets/discard-dialog.js';
import { useDiscardGuard } from '../tickets/use-discard-guard.js';
import { useTicketFormat } from '../tickets/format.js';
import {
  isOneOfValues,
  TICKET_STATES,
  type Substatus,
} from '../tickets/types.js';
import type { ListOutletContext } from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { usePendingOutcome } from '../use-pending-outcome.js';

const FORM_ID = 'substatus-form';
type State = 'loading' | 'ready' | 'gone' | 'failed';

/**
 * Routes `:status/new` and `:substatusId/edit` under Ticket statuses (design §3.8): a sub-status's name. A built-in's
 * name is optional; left empty it shows the system name again.
 */
export default function SubstatusDialogPage(): ReactElement {
  const { t } = useTranslation();
  const { substatusId, status } = useParams();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const savedRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  const creating = substatusId === undefined;
  const validStatus = isOneOfValues(TICKET_STATES, status);
  const [state, setState] = useState<State>(
    creating ? (validStatus ? 'ready' : 'gone') : 'loading',
  );
  return (
    <RouteDialog
      title={
        creating ? t('ticketStatuses.newTitle') : t('ticketStatuses.editTitle')
      }
      className='sm:max-w-md'
      beforeClose={guard.beforeClose}
      footer={
        <Footer creating={creating} state={state} submitting={submitting} />
      }
    >
      {creating && !validStatus ? (
        <LoadError error={undefined} notFound onRetry={() => undefined} />
      ) : (
        <SubstatusForm
          key={substatusId ?? status}
          substatusId={substatusId}
          status={validStatus ? status : undefined}
          onState={setState}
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
      )}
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
}: {
  readonly creating: boolean;
  readonly state: State;
  readonly submitting: boolean;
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
        disabled={state !== 'ready' || submitting}
      >
        {submitting ? <Spinner data-icon='inline-start' /> : null}
        {submitting
          ? t('actions.saving')
          : creating
            ? t('actions.add')
            : t('actions.save')}
      </Button>
    </>
  );
}

function SubstatusForm({
  substatusId,
  status,
  onState,
  onSubmittingChange,
  onDirtyChange,
  onDone,
}: {
  readonly substatusId: string | undefined;
  readonly status: Substatus['status'] | undefined;
  readonly onState: (state: State) => void;
  readonly onSubmittingChange: (submitting: boolean) => void;
  readonly onDirtyChange: (dirty: boolean) => void;
  /** Saved: nothing is unsaved any more, even while the dialog re-renders on its way out. */
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const { close } = useRouteOverlay();
  const { session } = useAuthentication();
  const { reload } = useOutletContext<ListOutletContext>();
  const outcome = usePendingOutcome<{
    readonly status: Substatus['status'] | undefined;
    readonly name: string;
  }>(`${session?.user.id}:support:${FORM_ID}`);
  const request = useListData<{ data: Substatus[] }>('ticketSubstatuses', {
    active: substatusId !== undefined,
  });
  const loaded = substatusId
    ? request.data?.data.find((item) => item.id === substatusId)
    : undefined;
  const [base, setBase] = useState<Substatus>();
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const [rootError, setRootError] = useState<string>();
  const [changed, setChanged] = useState<Substatus>();
  const [gone, setGone] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  // Filled once from the record as the server has it now (T3.8), during render rather than in an effect.
  if (loaded && !base) {
    setBase(loaded);
    setName(loaded.name ?? '');
  }
  const missing =
    gone ||
    statusOf(request.error) === 404 ||
    (substatusId !== undefined &&
      request.data !== undefined &&
      !loaded &&
      !base);
  useEffect(() => {
    if (missing) reload();
  }, [missing, reload]);
  useEffect(() => {
    onState(
      substatusId === undefined
        ? 'ready'
        : missing
          ? 'gone'
          : request.error && !base
            ? 'failed'
            : base
              ? 'ready'
              : 'loading',
    );
  }, [substatusId, missing, request.error, base, onState]);
  onDirtyChange(name !== (base?.name ?? ''));

  const builtIn = base?.builtIn === true;

  /** `again` repeats a create whose result is unknown, exactly as it was sent (same operation key). */
  async function submit(again?: {
    readonly status: Substatus['status'] | undefined;
    readonly name: string;
  }): Promise<void> {
    const value = again?.name ?? name.trim();
    if (!value && !builtIn) {
      setError(t('ticketStatuses.form.nameRequired'));
      nameRef.current?.focus();
      return;
    }
    if (nameWidth(value) > SUBSTATUS_NAME_MAX) {
      setError(t('support.nameTooLong', nameLimit(SUBSTATUS_NAME_MAX)));
      nameRef.current?.focus();
      return;
    }
    setError(undefined);
    setRootError(undefined);
    onSubmittingChange(true);
    try {
      let saved: Substatus;
      if (base) {
        const response = await api.request<{ data: Substatus }>({
          path: `ticketSubstatuses/${encodeURIComponent(base.id)}`,
          method: 'PATCH',
          json: { version: base.version, name: value || null },
        });
        saved = response.data;
      } else {
        const json = again ?? { status, name: value };
        const result = await outcome.run(json, (key) =>
          api.request<{ data: Substatus }>({
            path: 'ticketSubstatuses',
            method: 'POST',
            headers: { 'Idempotency-Key': key },
            json,
          }),
        );
        if (!result) return;
        saved = result.data;
      }
      toaster.show({
        type: 'success',
        title: base
          ? t('ticketStatuses.saved', { name: format.substatusName(saved) })
          : t('ticketStatuses.created', { name: format.substatusName(saved) }),
      });
      onSubmittingChange(false);
      onDone();
      reload();
      void close();
    } catch (failure: unknown) {
      const latest = changedRecord<Substatus>(failure);
      if (latest) {
        setChanged(latest);
        reload();
      } else if (reasonOf(failure) === 'SUBSTATUS_NAME_TAKEN') {
        setError(t('ticketStatuses.form.nameTaken'));
        nameRef.current?.focus();
      } else if (statusOf(failure) === 404) setGone(true);
      else
        setRootError(
          statusOf(failure) === 403
            ? t('support.saveError.forbidden')
            : t('supportEdit.saveFailed'),
        );
    } finally {
      onSubmittingChange(false);
    }
  }

  if (substatusId && (missing || (request.error && !base)))
    return (
      <LoadError
        error={missing ? undefined : request.error}
        notFound={missing}
        onRetry={request.reload}
      />
    );
  if (substatusId && !base) return <FormSkeleton fields={1} />;
  return (
    <form
      id={FORM_ID}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <FieldGroup>
        <UnknownOutcome
          outcome={outcome}
          onResend={(input) => void submit(input)}
          check={async () => {
            reload();
            return 'unclear';
          }}
          onReleased={(result) => {
            // The person saw it in the list: the dialog's work is done.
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
                  setChanged(undefined);
                }}
              >
                {t('supportEdit.loadLatest')}
              </Button>
            </AlertAction>
          </Alert>
        ) : rootError &&
          !(outcome.unknown && rootError === t('supportEdit.saveFailed')) ? (
          <Alert variant='destructive'>
            <AlertDescription>{rootError}</AlertDescription>
          </Alert>
        ) : null}
        <Field data-invalid={error ? true : undefined}>
          <FieldLabel htmlFor={`${FORM_ID}-name`}>
            {t('ticketStatuses.fields.name')}
            {builtIn ? null : <RequiredMark />}
          </FieldLabel>
          <NameInput
            ref={nameRef}
            id={`${FORM_ID}-name`}
            max={SUBSTATUS_NAME_MAX}
            value={name}
            autoComplete='off'
            placeholder={
              builtIn && base ? t(`tickets.substatus.${base.key}`) : undefined
            }
            aria-required={builtIn ? undefined : 'true'}
            aria-invalid={error ? true : undefined}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError(undefined);
            }}
          />
          {builtIn ? (
            <FieldDescription>
              {t('ticketStatuses.builtInNameHint')}
            </FieldDescription>
          ) : null}
          {error ? <FieldError>{error}</FieldError> : null}
        </Field>
      </FieldGroup>
    </form>
  );
}
