import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router';

import { RouteDialog } from '#components/route-dialog';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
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
import { Textarea } from '#components/ui/textarea';
import { useRouteOverlay } from '#components/use-route-overlay';
import { FIELD_GRID } from '#components/form-grid';

import { reasonOf, statusOf, violatedFields } from '../errors.js';
import { personMark } from '../option-marks.js';
import { RemotePicker } from '../remote-picker.js';
import { RequiredMark } from '../required-mark.js';
import { useNow } from '../tickets/columns.js';
import { DiscardDialog } from '../tickets/discard-dialog.js';
import { useTicketFormat } from '../tickets/format.js';
import { useDiscardGuard } from '../tickets/use-discard-guard.js';
import type { Named } from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import {
  type OriginalAttempt,
  recordedSince,
  usePendingOutcome,
} from '../use-pending-outcome.js';
import { type DueErrors, type DueValue, dueErrorsOf, readDue } from './due.js';
import { DueInput } from './due-input.js';
import type { TaskDetail, TaskSummary, TasksOutletContext } from './types.js';

const FORM_ID = 'task-new-form';

interface NewTaskInput {
  readonly title: string;
  readonly description: string | null;
  readonly ownerId: string;
  readonly dueAt: string | null;
  readonly ticketIds?: string[];
}

type Failure =
  | {
      readonly kind: 'message';
      readonly message: string;
      /** The plain failure, which the unknown-result explanation replaces while it shows. */
      readonly generic?: boolean;
    }
  | { readonly kind: 'ticketGone' }
  | { readonly kind: 'sessionExpired' };

/**
 * Route `new` under a tasks view, and `new-task` under a ticket page with the ticket linked (design §3.3). From a
 * list the new task opens over it; from a ticket the dialog closes back to the ticket and its Tasks card.
 */
export default function NewTaskPage(): ReactElement {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const [ticketGone, setTicketGone] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  // Created: nothing is unsaved any more, even while the form re-renders on its way out.
  const savedRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  return (
    <RouteDialog
      title={t('tasks.form.newTitle')}
      beforeClose={guard.beforeClose}
      footer={<Footer submitting={submitting} ticketGone={ticketGone} />}
    >
      <NewTaskForm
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
        onTicketGone={() => {
          dirtyRef.current = false;
          setTicketGone(true);
        }}
      />
      <DiscardDialog
        {...guard.dialog}
        title={t('tasks.form.discardTitle')}
        description={t('tasks.form.discardDescription')}
      />
    </RouteDialog>
  );
}

function Footer({
  submitting,
  ticketGone,
}: {
  readonly submitting: boolean;
  readonly ticketGone: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const { close } = useRouteOverlay();
  // The ticket is gone: creating again is bound to fail, so only Close remains (R3).
  if (ticketGone)
    return (
      <Button type='button' variant='outline' onClick={() => void close()}>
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
      <Button type='submit' form={FORM_ID} disabled={submitting}>
        {submitting ? <Spinner data-icon='inline-start' /> : null}
        {submitting ? t('actions.saving') : t('actions.create')}
      </Button>
    </>
  );
}

interface Errors {
  readonly title?: string;
  readonly description?: string;
  readonly owner?: string;
  readonly due?: DueErrors;
}

function NewTaskForm({
  onSubmittingChange,
  onDirtyChange,
  onDone,
  onTicketGone,
}: {
  readonly onSubmittingChange: (submitting: boolean) => void;
  readonly onDirtyChange: (dirty: boolean) => void;
  readonly onDone: () => void;
  readonly onTicketGone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const navigate = useNavigate();
  const location = useLocation();
  const format = useTicketFormat();
  const now = useNow();
  const { close } = useRouteOverlay();
  const { session } = useAuthentication();
  const context = useOutletContext<TasksOutletContext>();
  const { fromTicket } = context;
  const outcome = usePendingOutcome<NewTaskInput>(
    `${session?.user.id}:support:${FORM_ID}`,
  );
  // The task a check found: opened as a created one once the operation is released.
  const foundRef = useRef<TaskSummary | undefined>(undefined);
  const me = useMemo<Named | null>(
    () =>
      session ? { id: session.user.id, name: session.user.name ?? '' } : null,
    [session],
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  // Everyone starts as the owner of what they create (design §3.3); any enabled person may own a task. Until someone
  // picks, the owner is "me", which also covers a dialog opened by its URL before the session has answered.
  const [picked, setPicked] = useState<{ readonly owner: Named | null }>();
  const owner = picked ? picked.owner : me;
  const [due, setDue] = useState<DueValue>({ date: undefined, time: '' });
  const [errors, setErrors] = useState<Errors>({});
  // Set by a failed submit: from then on each field is checked again as it changes (guideline T3.3).
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<Failure>();
  const entryRef = useRef(false);

  onDirtyChange(
    failure?.kind !== 'ticketGone' &&
      (title.trim() !== '' ||
        description.trim() !== '' ||
        due.date !== undefined ||
        due.time !== ''),
  );

  const titleError = (value: string): string | undefined =>
    !value.trim()
      ? t('tasks.form.titleRequired')
      : value.length > 255
        ? t('support.tooLong', { max: 255 })
        : undefined;
  const descriptionError = (value: string): string | undefined =>
    value.length > 30000 ? t('support.tooLong', { max: 30000 }) : undefined;
  const ownerError = (value: Named | null): string | undefined =>
    value ? undefined : t('tasks.form.ownerRequired');
  const check = (next: {
    title?: string;
    description?: string;
    owner?: Named | null;
    due?: DueValue;
  }): Errors => ({
    title: titleError(next.title ?? title),
    description: descriptionError(next.description ?? description),
    owner: ownerError(next.owner === undefined ? owner : next.owner),
    due: dueErrorsOf(next.due ?? due, t),
  });
  const recheck = (next: Parameters<typeof check>[0]): void => {
    if (checking) setErrors(check(next));
  };

  /** `again` repeats a create whose result is unknown, exactly as it was sent (same operation key). */
  async function submit(again?: NewTaskInput): Promise<void> {
    if (entryRef.current) return;
    const found = again ? {} : check({});
    const dueRead = again ? { iso: again.dueAt } : readDue(due, t);
    if (
      found.title ||
      found.description ||
      found.owner ||
      'errors' in dueRead
    ) {
      setErrors(found);
      setChecking(true);
      // Focus goes to the first field with an error (T3.3).
      const first = found.title
        ? `${FORM_ID}-title`
        : found.description
          ? `${FORM_ID}-description`
          : found.owner
            ? `${FORM_ID}-owner`
            : found.due?.date
              ? `${FORM_ID}-due-date`
              : `${FORM_ID}-due-time`;
      document.getElementById(first)?.focus();
      return;
    }
    const json: NewTaskInput = again ?? {
      title: title.trim(),
      description: description.trim() ? description : null,
      ownerId: owner?.id ?? '',
      dueAt: dueRead.iso,
      ...(fromTicket ? { ticketIds: [fromTicket.id] } : {}),
    };
    entryRef.current = true;
    onSubmittingChange(true);
    setFailure(undefined);
    let created: TaskDetail;
    try {
      const result = await outcome.run(json, (key) =>
        api.request<{ data: TaskDetail }>({
          path: 'tasks',
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          json,
        }),
      );
      if (!result) return;
      created = result.data;
    } catch (error: unknown) {
      const status = statusOf(error);
      const reason = reasonOf(error);
      const fields = violatedFields(error);
      setChecking(true);
      // Every field the server named, each with the message that fits it (a length or a missing value).
      const fieldErrors: Errors = {
        ...(fields.includes('title')
          ? {
              title:
                title.trim().length > 255
                  ? t('support.tooLong', { max: 255 })
                  : t('tasks.form.titleRequired'),
            }
          : {}),
        ...(fields.includes('description')
          ? { description: t('support.tooLong', { max: 30000 }) }
          : {}),
        ...(reason === 'OWNER_INVALID' || fields.includes('ownerId')
          ? { owner: t('support.ownerInvalid') }
          : {}),
        ...(fields.includes('dueAt')
          ? { due: { date: t('tasks.dueInput.dateRequired') } }
          : {}),
      };
      if (Object.keys(fieldErrors).length > 0) setErrors(fieldErrors);
      else if (
        reason === 'TICKET_INVALID' ||
        reason === 'TICKET_NOT_FOUND' ||
        (status === 404 && fromTicket)
      ) {
        setFailure({ kind: 'ticketGone' });
        onTicketGone();
      } else if (reason === 'TICKET_HANDLE_DENIED')
        setFailure({ kind: 'message', message: t('tasks.error.ticketDenied') });
      else if (status === 401) setFailure({ kind: 'sessionExpired' });
      else
        setFailure({
          kind: 'message',
          message:
            status === 403
              ? t('support.error.forbidden')
              : t('tasks.form.createFailed'),
          generic: status !== 403,
        });
      return;
    } finally {
      entryRef.current = false;
      onSubmittingChange(false);
    }
    await opened(created);
  }

  async function opened(created: {
    readonly id: string;
    readonly title: string;
  }): Promise<void> {
    onDone();
    toaster.show({
      type: 'success',
      title: t('tasks.created', { title: created.title }),
    });
    context.reload();
    if (fromTicket) {
      // Back to the ticket: its Tasks card shows the task and takes the focus (design §3.3).
      await close();
      context.focusTask?.(created.id);
      return;
    }
    // The new task opens over the same view, in place of this dialog; its title takes the focus.
    void navigate(
      {
        pathname: `../${encodeURIComponent(created.id)}`,
        search: location.search,
      },
      { relative: 'path', replace: true, state: { focusTitle: true } },
    );
  }

  /** The tasks as the server has them: one owned as asked, with this title, made since the attempt? */
  async function checkOutcome(
    original: OriginalAttempt<NewTaskInput> | undefined,
  ): Promise<'found' | 'notFound'> {
    context.reload();
    if (!original) return 'notFound';
    const { input } = original;
    const { data } = await api.request<{ data: TaskSummary[] }>({
      path: 'tasks',
      query: {
        view: input.ownerId === me?.id ? 'mine' : 'all',
        q: input.title,
        sort: 'createdAt',
        order: 'desc',
      },
    });
    const row = data.find(
      (item) =>
        item.title === input.title &&
        item.ownerId === input.ownerId &&
        recordedSince(item.createdAt, original),
    );
    if (!row) return 'notFound';
    foundRef.current = row;
    return 'found';
  }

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
          check={checkOutcome}
          onReleased={(result) => {
            const row = foundRef.current;
            foundRef.current = undefined;
            if (result === 'committed' && row) void opened(row);
          }}
        />
        {failure?.kind === 'sessionExpired' ? (
          <SessionExpiredAlert inline />
        ) : failure?.kind === 'ticketGone' ? (
          <Alert variant='destructive'>
            <AlertDescription>
              {t('tasks.error.ticketNotFound')}
            </AlertDescription>
          </Alert>
        ) : failure && !(failure.generic && outcome.unknown) ? (
          <Alert variant='destructive'>
            <AlertDescription>{failure.message}</AlertDescription>
          </Alert>
        ) : null}
        {fromTicket ? (
          <Field>
            <FieldLabel>{t('tasks.form.linkedTicket')}</FieldLabel>
            <p className='text-sm break-words'>
              {format.number(fromTicket.number)} · {fromTicket.title}
            </p>
          </Field>
        ) : null}
        <Field data-invalid={errors.title ? true : undefined} data-wide>
          <FieldLabel htmlFor={`${FORM_ID}-title`}>
            {t('tasks.fields.title')}
            <RequiredMark />
          </FieldLabel>
          <Input
            id={`${FORM_ID}-title`}
            value={title}
            autoComplete='off'
            aria-required='true'
            aria-invalid={errors.title ? true : undefined}
            onChange={(event) => {
              setTitle(event.target.value);
              recheck({ title: event.target.value });
            }}
          />
          {errors.title ? <FieldError>{errors.title}</FieldError> : null}
        </Field>
        <Field data-invalid={errors.description ? true : undefined}>
          <FieldLabel htmlFor={`${FORM_ID}-description`}>
            {t('tasks.fields.description')}
          </FieldLabel>
          <Textarea
            id={`${FORM_ID}-description`}
            rows={5}
            value={description}
            aria-invalid={errors.description ? true : undefined}
            onChange={(event) => {
              setDescription(event.target.value);
              recheck({ description: event.target.value });
            }}
          />
          <FieldDescription>{t('tasks.form.markdownHint')}</FieldDescription>
          {errors.description ? (
            <FieldError>{errors.description}</FieldError>
          ) : null}
        </Field>
        <Field data-invalid={errors.owner ? true : undefined}>
          <FieldLabel htmlFor={`${FORM_ID}-owner`}>
            {t('tasks.fields.owner')}
            <RequiredMark />
          </FieldLabel>
          <RemotePicker
            id={`${FORM_ID}-owner`}
            name='owner'
            path='supportAssignees'
            mark={personMark}
            value={owner}
            onChange={(value) => {
              setPicked({ owner: value });
              recheck({ owner: value });
            }}
            invalid={Boolean(errors.owner)}
            placeholder={t('tasks.owner.placeholder')}
          />
          {errors.owner ? <FieldError>{errors.owner}</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel>{t('tasks.fields.dueAt')}</FieldLabel>
          <DueInput
            idPrefix={`${FORM_ID}-due`}
            value={due}
            errors={errors.due ?? {}}
            now={now}
            onChange={(value) => {
              setDue(value);
              recheck({ due: value });
            }}
          />
        </Field>
      </FieldGroup>
    </form>
  );
}
