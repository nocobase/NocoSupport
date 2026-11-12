import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router';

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
import { useListData } from '#hooks/use-list-data';

import { DescriptionEditor } from '../attachments/description-editor.js';
import { changedRecord, statusOf, violatedFields } from '../errors.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { FormSkeleton } from '../skeletons.js';
import { DiscardDialog } from './discard-dialog.js';
import { useDiscardGuard } from './use-discard-guard.js';
import { useTicketFormat } from './format.js';
import type { TicketDetail, TicketPageOutletContext } from './types.js';

const FORM_ID = 'ticket-edit-form';

/**
 * Route `edit` under the ticket page (design I-9): its title, and the description of a ticket a colleague wrote down,
 * from the ticket as it is now (guideline T3.8). A ticket changed meanwhile keeps what was typed and offers the latest values.
 */
export default function EditTicketPage(): ReactElement {
  const { t } = useTranslation();
  const context = useOutletContext<TicketPageOutletContext>();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const savedRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  const [state, setState] = useState<'loading' | 'ready' | 'gone' | 'failed'>(
    'loading',
  );
  return (
    <RouteDialog
      title={t('tickets.edit.title')}
      className='sm:max-w-md'
      beforeClose={guard.beforeClose}
      footer={<Footer state={state} submitting={submitting} />}
    >
      <EditForm
        ticketId={context.ticket.id}
        context={context}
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
      <DiscardDialog
        {...guard.dialog}
        title={t('supportEdit.discardTitle')}
        description={t('supportEdit.discardDescription')}
      />
    </RouteDialog>
  );
}

function Footer({
  state,
  submitting,
}: {
  readonly state: 'loading' | 'ready' | 'gone' | 'failed';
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
        {submitting ? t('actions.saving') : t('actions.save')}
      </Button>
    </>
  );
}

function EditForm({
  ticketId,
  context,
  onState,
  onSubmittingChange,
  onDirtyChange,
  onDone,
}: {
  readonly ticketId: string;
  readonly context: TicketPageOutletContext;
  readonly onState: (state: 'loading' | 'ready' | 'gone' | 'failed') => void;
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
  const request = useListData<{ data: TicketDetail }>(
    `tickets/${encodeURIComponent(ticketId)}`,
  );
  const [base, setBase] = useState<TicketDetail>();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<{
    title?: string;
    description?: string;
    root?: string;
  }>({});
  // Set by a failed save; from then on the fields are checked again as they change (guideline T3.3).
  const [checking, setChecking] = useState(false);
  const [changed, setChanged] = useState<TicketDetail>();
  const [goneOnSave, setGoneOnSave] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  // The latest ticket fills the form once (T3.8); a later read does not overwrite what is being typed.
  const loaded = request.data?.data;
  if (loaded && !base) {
    setBase(loaded);
    setTitle(loaded.title);
    setDescription(loaded.description ?? '');
  }
  const notFound = goneOnSave || statusOf(request.error) === 404;
  // A ticket found gone is the dialog's own state first (This record does not exist… + Close, design §5); the page behind
  // learns it once the dialog closes, since the page cannot stay without its ticket.
  const goneRef = useRef(false);
  const onNotFoundRef = useRef(context.onNotFound);
  useEffect(() => {
    goneRef.current = notFound;
    onNotFoundRef.current = context.onNotFound;
  }, [notFound, context.onNotFound]);
  useEffect(
    () => () => {
      if (goneRef.current) onNotFoundRef.current();
    },
    [],
  );
  useEffect(() => {
    onState(
      notFound
        ? 'gone'
        : request.error && !base
          ? 'failed'
          : base
            ? 'ready'
            : 'loading',
    );
  }, [notFound, request.error, base, onState]);
  onDirtyChange(
    base !== undefined &&
      (title !== base.title || description !== (base.description ?? '')),
  );

  const titleError = (value: string): string | undefined =>
    !value.trim()
      ? t('tickets.form.titleRequired')
      : value.length > 255
        ? t('tickets.form.tooLong', { max: 255 })
        : undefined;
  const descriptionError = (value: string): string | undefined =>
    value.length > 30000
      ? t('tickets.form.tooLong', { max: 30000 })
      : undefined;

  async function submit(): Promise<void> {
    if (!base) return;
    const next: typeof errors = {
      title: titleError(title),
      description: descriptionError(description),
    };
    setErrors(next);
    if (next.title || next.description) setChecking(true);
    if (next.title) {
      titleRef.current?.focus();
      return;
    }
    if (next.description) {
      document.getElementById(`${FORM_ID}-description`)?.focus();
      return;
    }
    const json: Record<string, unknown> = { version: base.version };
    if (title.trim() !== base.title) json.title = title.trim();
    if (description !== (base.description ?? ''))
      json.description = description.trim() ? description : null;
    if (Object.keys(json).length === 1) {
      onDone();
      void close();
      return;
    }
    onSubmittingChange(true);
    try {
      const { data } = await api.request<{ data: TicketDetail }>({
        path: `tickets/${encodeURIComponent(base.id)}`,
        method: 'PATCH',
        json,
      });
      context.onSaved(data);
      toaster.show({
        type: 'success',
        title: t('tickets.edit.saved', { number: format.number(data.number) }),
      });
      onSubmittingChange(false);
      onDone();
      await close();
      context.focusTitle();
    } catch (error: unknown) {
      const latest = changedRecord<TicketDetail>(error);
      const fields = violatedFields(error);
      if (latest) {
        // Kept as typed; "Load latest" replaces it deliberately (§5).
        setChanged(latest);
        context.onSaved(latest);
      } else if (statusOf(error) === 404) setGoneOnSave(true);
      else if (fields.includes('title')) {
        setChecking(true);
        setErrors({ title: t('tickets.form.titleRequired') });
      } else if (fields.includes('description')) {
        setChecking(true);
        setErrors({ description: t('tickets.form.tooLong', { max: 30000 }) });
      } else
        setErrors({
          root:
            statusOf(error) === 403
              ? t('support.saveError.forbidden')
              : t('supportEdit.saveFailed'),
        });
    } finally {
      onSubmittingChange(false);
    }
  }

  if (notFound || (request.error && !base))
    return (
      <LoadError
        error={notFound ? undefined : request.error}
        notFound={notFound}
        notFoundMessage={t('tickets.error.notFound')}
        onRetry={request.reload}
      />
    );
  if (!base) return <FormSkeleton fields={2} />;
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
                  setTitle(changed.title);
                  setDescription(changed.description ?? '');
                  setChanged(undefined);
                  setErrors({});
                }}
              >
                {t('supportEdit.loadLatest')}
              </Button>
            </AlertAction>
          </Alert>
        ) : errors.root ? (
          <Alert variant='destructive'>
            <AlertDescription>{errors.root}</AlertDescription>
          </Alert>
        ) : null}
        <Field data-invalid={errors.title ? true : undefined}>
          <FieldLabel htmlFor={`${FORM_ID}-title`}>
            {t('tickets.fields.title')}
            <RequiredMark />
          </FieldLabel>
          <Input
            ref={titleRef}
            id={`${FORM_ID}-title`}
            value={title}
            autoComplete='off'
            aria-required='true'
            aria-invalid={errors.title ? true : undefined}
            onChange={(event) => {
              setTitle(event.target.value);
              // After a failed save the field is checked again as it changes (guideline T3.3).
              const next = event.target.value;
              if (checking)
                setErrors((e) => ({ ...e, title: titleError(next) }));
            }}
          />
          {errors.title ? <FieldError>{errors.title}</FieldError> : null}
        </Field>
        {/* Only a ticket a colleague wrote down has a description of the team's to change: any other's is what the
            customer wrote, and what the team adds goes in a note. */}
        {base.source !== 'manual' ? (
          <FieldDescription>
            {t('tickets.edit.descriptionFromCustomer')}
          </FieldDescription>
        ) : (
          <Field data-invalid={errors.description ? true : undefined}>
            <FieldLabel htmlFor={`${FORM_ID}-description`}>
              {t('tickets.fields.description')}
            </FieldLabel>
            <DescriptionEditor
              id={`${FORM_ID}-description`}
              label={t('tickets.fields.description')}
              value={description}
              files={base?.descriptionFiles}
              invalid={Boolean(errors.description)}
              onChange={(next) => {
                setDescription(next);
                if (checking)
                  setErrors((e) => ({
                    ...e,
                    description: descriptionError(next),
                  }));
              }}
            />
            {errors.description ? (
              <FieldError>{errors.description}</FieldError>
            ) : null}
          </Field>
        )}
      </FieldGroup>
    </form>
  );
}
