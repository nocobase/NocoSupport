import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useMemo, useRef, useState } from 'react';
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
import { useRouteOverlay } from '#components/use-route-overlay';
import { FIELD_GRID } from '#components/form-grid';

import { AttachFilesField } from '../attachments/attach-files-field.js';
import { DescriptionEditor } from '../attachments/description-editor.js';
import { sendBlockedReason } from '../attachments/drop.js';
import { inlineFileIds } from '../attachments/inline-files.js';
import { usePendingFiles } from '../attachments/use-pending-files.js';
import {
  reasonOf,
  statusOf,
  unattachableFiles,
  unreachableTickets,
  violatedFields,
} from '../errors.js';
import { personMark } from '../option-marks.js';
import { RemoteMultiPicker, RemotePicker } from '../remote-picker.js';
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
import { DuePicker } from './due-input.js';
import type {
  TaskDetail,
  TaskSummary,
  TasksOutletContext,
  TicketRef,
} from './types.js';

const FORM_ID = 'task-new-form';

interface NewTaskInput {
  readonly title: string;
  readonly description: string | null;
  readonly ownerId: string;
  readonly dueAt: string | null;
  readonly ticketIds?: string[];
  readonly fileIds?: readonly string[];
}

type Failure =
  | {
      readonly kind: 'message';
      readonly message: string;
      /** The plain failure, which the unknown-result explanation replaces while it shows. */
      readonly generic?: boolean;
    }
  | { readonly kind: 'sessionExpired' };

/** A ticket as the picker lists it, the same as the ticket a new task starts linked to. */
function ticketOption(
  ticket: TicketRef,
  format: { readonly number: (value: number) => string },
): Named {
  return {
    id: ticket.id,
    name: `${format.number(ticket.number)} · ${ticket.title}`,
  };
}

/**
 * Route `new` under a tasks view, and `new-task` under a ticket page with the ticket linked (design §3.3). From a
 * list the new task opens over it; from a ticket the dialog closes back to the ticket and its Tasks card.
 */
export default function NewTaskPage(): ReactElement {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  // Created: nothing is unsaved any more, even while the form re-renders on its way out.
  const savedRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  return (
    <RouteDialog
      title={t('tasks.form.newTitle')}
      beforeClose={guard.beforeClose}
      footer={<Footer submitting={submitting} />}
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
}: {
  readonly submitting: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const { close } = useRouteOverlay();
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
  readonly tickets?: string;
  readonly owner?: string;
  readonly due?: DueErrors;
}

function NewTaskForm({
  onSubmittingChange,
  onDirtyChange,
  onDone,
}: {
  readonly onSubmittingChange: (submitting: boolean) => void;
  readonly onDirtyChange: (dirty: boolean) => void;
  readonly onDone: () => void;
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
  const [tickets, setTickets] = useState<readonly Named[]>(() =>
    fromTicket ? [ticketOption(fromTicket, format)] : [],
  );
  // The endpoint lists what the viewer may handle; without that, a ticket opened here is all there is to link.
  const canLinkTickets = useCan({
    resource: { type: 'composite', id: 'support.tickets' },
    action: 'handle',
  });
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
  const pending = usePendingFiles({
    kind: 'staff',
    onSessionExpired: () => setFailure({ kind: 'sessionExpired' }),
  });
  const { setLocked } = pending;
  useEffect(() => {
    setLocked(outcome.unknown);
  }, [outcome.unknown, setLocked]);
  // A dialog closed without creating drops its uploads (best effort; the server's cleanup collects the rest).
  const createdRef = useRef(false);
  const discardRef = useRef(pending.discard);
  discardRef.current = pending.discard;
  useEffect(
    () => () => {
      if (!createdRef.current) discardRef.current();
    },
    [],
  );

  onDirtyChange(
    title.trim() !== '' ||
      description.trim() !== '' ||
      due.date !== undefined ||
      due.time !== '' ||
      pending.items.length > 0 ||
      tickets.some((ticket) => ticket.id !== fromTicket?.id) ||
      (fromTicket !== undefined && tickets.length === 0),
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
    // Files still uploading or failed hold Create; the line under the description says why.
    if (pending.blocking) return;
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
            : `${FORM_ID}-due`;
      document.getElementById(first)?.focus();
      return;
    }
    const inline = inlineFileIds(description);
    const fileIds = pending.ids.filter((id) => inline.has(id));
    const json: NewTaskInput = again ?? {
      title: title.trim(),
      description: description.trim() ? description : null,
      ownerId: owner?.id ?? '',
      dueAt: dueRead.iso,
      ...(tickets.length > 0
        ? { ticketIds: tickets.map((ticket) => ticket.id) }
        : {}),
      ...(fileIds.length > 0 ? { fileIds } : {}),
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
      if (reason === 'FILE_NOT_ATTACHABLE') {
        pending.markNotAttachable(unattachableFiles(error));
        return;
      }
      if (reason === 'TOO_MANY_ATTACHMENTS') {
        setFailure({
          kind: 'message',
          message: t('attachments.tooManyOnSend', {
            max: pending.policy?.maxFiles ?? pending.items.length,
          }),
        });
        return;
      }
      if (reason === 'TICKET_INVALID' || reason === 'TICKET_HANDLE_DENIED') {
        // The ticket it names stays chosen, for the person to take out: the rest of the form is still good.
        const refused = tickets.find((ticket) =>
          unreachableTickets(error).includes(ticket.id),
        );
        const number = refused?.name.split(' · ')[0];
        setErrors({
          tickets:
            reason === 'TICKET_INVALID'
              ? number
                ? t('tasks.error.ticketGoneNamed', { number })
                : t('tasks.error.ticketNotFound')
              : number
                ? t('tasks.error.ticketDeniedNamed', { number })
                : t('tasks.error.ticketDenied'),
        });
        document.getElementById(`${FORM_ID}-tickets`)?.focus();
        return;
      }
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
    createdRef.current = true;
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
        ) : failure && !(failure.generic && outcome.unknown) ? (
          <Alert variant='destructive'>
            <AlertDescription>{failure.message}</AlertDescription>
          </Alert>
        ) : null}
        {canLinkTickets || fromTicket ? (
          <Field data-invalid={errors.tickets ? true : undefined} data-wide>
            <FieldLabel htmlFor={`${FORM_ID}-tickets`}>
              {t('tasks.form.linkedTicket')}
            </FieldLabel>
            <RemoteMultiPicker
              id={`${FORM_ID}-tickets`}
              path='taskTicketOptions'
              value={tickets}
              invalid={Boolean(errors.tickets)}
              placeholder={t('tasks.links.ticketPlaceholder')}
              aria-label={t('tasks.form.linkedTicket')}
              toOption={(row: TicketRef) => ticketOption(row, format)}
              onChange={(next) => {
                setTickets(next);
                if (errors.tickets)
                  setErrors((current) => ({
                    ...current,
                    tickets: undefined,
                  }));
              }}
            />
            {errors.tickets ? <FieldError>{errors.tickets}</FieldError> : null}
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
          <DescriptionEditor
            id={`${FORM_ID}-description`}
            label={t('tasks.fields.description')}
            value={description}
            pending={pending}
            invalid={Boolean(errors.description)}
            onChange={(next) => {
              setDescription(next);
              recheck({ description: next });
            }}
          />
          <AttachFilesField pending={pending} hideButton hideDone />
          {sendBlockedReason(pending, t) ? (
            <FieldDescription>{sendBlockedReason(pending, t)}</FieldDescription>
          ) : null}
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
          <FieldLabel htmlFor={`${FORM_ID}-due`}>
            {t('tasks.fields.dueAt')}
          </FieldLabel>
          <DuePicker
            id={`${FORM_ID}-due`}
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
