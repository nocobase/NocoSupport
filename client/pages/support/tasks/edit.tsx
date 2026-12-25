import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router';

import { FeedbackForm } from '#components/feedback-form';
import { RouteDialog } from '#components/route-dialog';
import { Alert, AlertAction, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import { Field, FieldError, FieldGroup } from '#components/ui/field';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';
import { useListData } from '#hooks/use-list-data';

import { DescriptionEditor } from '../attachments/lazy-description-editor.js';
import { NameLabel } from '../name-input.js';
import {
  nameLimit,
  nameWidth,
  REQUEST_TEXT_MAX,
  TICKET_TITLE_MAX,
} from '../name-width.js';
import { changedRecord, statusOf, violatedFields } from '../errors.js';
import { SessionExpiredAlert } from '#components/session-expired-alert';

import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { FormSkeleton } from '../skeletons.js';
import type { TaskDetail, TaskPageOutletContext } from './types.js';

const FORM_ID = 'task-edit-form';

/**
 * Route `edit` under the task page (design §3.5): its title and description, from the task as it is now (guideline
 * T3.8). A task changed meanwhile keeps what was typed and offers the latest values. Default width (`sm:max-w-2xl`)
 * for a Markdown description.
 */
export default function EditTaskPage(): ReactElement {
  const { t } = useTranslation();
  const context = useOutletContext<TaskPageOutletContext>();
  const [submitting, setSubmitting] = useState(false);
  const [state, setState] = useState<'loading' | 'ready' | 'gone' | 'failed'>(
    'loading',
  );
  return (
    // Leaving with changes asks first, by every way out: the dialog's own question, from the form's values.
    <RouteDialog
      title={t('tasks.form.editTitle')}
      footer={<Footer state={state} submitting={submitting} />}
    >
      <EditForm
        taskId={context.task.id}
        context={context}
        onState={setState}
        onSubmittingChange={setSubmitting}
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
  taskId,
  context,
  onState,
  onSubmittingChange,
}: {
  readonly taskId: string;
  readonly context: TaskPageOutletContext;
  readonly onState: (state: 'loading' | 'ready' | 'gone' | 'failed') => void;
  readonly onSubmittingChange: (submitting: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const navigate = useNavigate();
  const location = useLocation();
  // Back to the task, as closing the dialog does: the form's submission leaves this way, as `close()` does nothing
  // while the form's save runs.
  const leave = () =>
    Promise.resolve(
      navigate({ pathname: '..', search: location.search }, { replace: true }),
    );
  const request = useListData<{ data: TaskDetail }>(
    `tasks/${encodeURIComponent(taskId)}`,
  );
  const [base, setBase] = useState<TaskDetail>();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<{
    title?: string;
    description?: string;
    root?: string;
  }>({});
  // Set by a failed save; from then on the fields are checked again as they change (guideline T3.3).
  const [checking, setChecking] = useState(false);
  const [changed, setChanged] = useState<TaskDetail>();
  const [goneOnSave, setGoneOnSave] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  // The dialog takes focus while it still shows a skeleton; once the task has loaded, Title is where editing starts.
  const focusedRef = useRef(false);
  useEffect(() => {
    if (!base || focusedRef.current) return;
    focusedRef.current = true;
    titleRef.current?.focus();
  }, [base]);

  // The latest task fills the form once (T3.8); a later read does not overwrite what is being typed.
  const loaded = request.data?.data;
  if (loaded && !base) {
    setBase(loaded);
    setTitle(loaded.title);
    setDescription(loaded.description ?? '');
  }
  const notFound = goneOnSave || statusOf(request.error) === 404;
  // A task found gone is the dialog's own state first (This record does not exist… + Close, design §5); the page behind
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
  // Saved: nothing is unsaved any more, even while the dialog re-renders on its way out.
  const savedRef = useRef(false);

  // Held as a ticket's subject and description are, by width (`name-width.ts`).
  const titleError = (value: string): string | undefined =>
    !value.trim()
      ? t('tasks.form.titleRequired')
      : nameWidth(value) > TICKET_TITLE_MAX
        ? t('support.nameTooLong', nameLimit(TICKET_TITLE_MAX))
        : undefined;
  const descriptionError = (value: string): string | undefined =>
    nameWidth(value) > REQUEST_TEXT_MAX
      ? t('support.nameTooLong', nameLimit(REQUEST_TEXT_MAX))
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
      savedRef.current = true;
      await leave();
      return;
    }
    onSubmittingChange(true);
    try {
      const { data } = await api.request<{ data: TaskDetail }>({
        path: `tasks/${encodeURIComponent(base.id)}`,
        method: 'PATCH',
        json,
      });
      context.onSaved(data);
      toaster.show({
        type: 'success',
        title: t('tasks.saved', {
          number: t('tasks.numberLabel', { number: data.number }),
          title: data.title,
        }),
      });
      onSubmittingChange(false);
      savedRef.current = true;
      await leave();
      context.focusTitle();
    } catch (error: unknown) {
      const latest = changedRecord<TaskDetail>(error);
      const fields = violatedFields(error);
      if (latest) {
        // Kept as typed; "Load latest" replaces it deliberately (§5).
        setChanged(latest);
        context.onSaved(latest);
      } else if (statusOf(error) === 404) setGoneOnSave(true);
      else if (fields.includes('title')) {
        setChecking(true);
        setErrors({
          title: titleError(title) ?? t('tasks.form.titleRequired'),
        });
      } else if (fields.includes('description')) {
        setChecking(true);
        setErrors({
          description:
            descriptionError(description) ??
            t('support.nameTooLong', nameLimit(REQUEST_TEXT_MAX)),
        });
      } else
        setErrors({
          root:
            statusOf(error) === 401
              ? 'sessionExpired'
              : statusOf(error) === 403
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
        notFoundMessage={t('tasks.error.notFound')}
        onRetry={request.reload}
      />
    );
  if (!base) return <FormSkeleton fields={2} />;
  const saved = { title: base.title, description: base.description ?? '' };
  return (
    <FeedbackForm
      id={FORM_ID}
      noValidate
      // Compared with the task as it was read, or as "Load latest" replaced it; once saved, nothing is unsaved.
      values={() => (savedRef.current ? saved : { title, description })}
      savedValues={saved}
      onSubmit={async () => {
        await submit();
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
        ) : errors.root === 'sessionExpired' ? (
          <SessionExpiredAlert inline />
        ) : errors.root ? (
          <Alert variant='destructive'>
            <AlertDescription>{errors.root}</AlertDescription>
          </Alert>
        ) : null}
        <Field data-invalid={errors.title ? true : undefined}>
          <NameLabel
            htmlFor={`${FORM_ID}-title`}
            max={TICKET_TITLE_MAX}
            value={title}
          >
            {t('tasks.fields.title')}
            <RequiredMark />
          </NameLabel>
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
        <Field data-invalid={errors.description ? true : undefined}>
          <NameLabel
            htmlFor={`${FORM_ID}-description`}
            max={REQUEST_TEXT_MAX}
            value={description}
          >
            {t('tasks.fields.description')}
          </NameLabel>
          <DescriptionEditor
            id={`${FORM_ID}-description`}
            label={t('tasks.fields.description')}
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
      </FieldGroup>
    </FeedbackForm>
  );
}
