import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { SparklesIcon } from 'lucide-react';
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
import { useListData } from '#hooks/use-list-data';

import { AttachFilesField } from '../attachments/attach-files-field.js';
import { DescriptionEditor } from '../attachments/description-editor.js';
import { NameLabel } from '../name-input.js';
import {
  nameLimit,
  nameWidth,
  REQUEST_TEXT_MAX,
  TICKET_TITLE_MAX,
} from '../name-width.js';
import { sendBlockedReason } from '../attachments/drop.js';
import { inlineFileIds } from '../attachments/inline-files.js';
import { usePendingFiles } from '../attachments/use-pending-files.js';
import {
  EXTERNAL_REASONS,
  followingTask,
  reasonOf,
  statusOf,
  unattachableFiles,
  unreachableTickets,
  violatedFields,
} from '../errors.js';
import { personMark } from '../option-marks.js';
import {
  type CodedOption,
  RemoteMultiPicker,
  RemotePicker,
} from '../remote-picker.js';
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
import { RepoField } from '../github/repo-field.js';
import { AssigneeField, type ExternalAssignee } from './assignee-field.js';
import type { ExternalMode, NewTaskState } from './add-task-menu.js';
import {
  isContainer,
  platformTakesFiles,
  type TaskPlatform,
  usePlatformCopy,
} from './platform-copy.js';
import { DuePicker } from './due-input.js';
import type {
  TaskDetail,
  TaskExternalPlatform,
  TaskSummary,
  TasksOutletContext,
  TicketOption,
} from './types.js';
import { ticketOption } from './ticket-option.js';

const FORM_ID = 'task-new-form';

interface NewTaskInput {
  /** Absent when the task follows an issue: then it is the issue's. */
  readonly title?: string;
  readonly description?: string | null;
  /** A GitHub issue the task follows from the start. */
  readonly externalUrl?: string;
  /** A repository to open a new issue in, which the task then follows. */
  readonly externalRepo?: string;
  readonly externalPlatform?: string;
  readonly externalAssignee?: string;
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

/**
 * Which GitHub dialog this is, when opened from Add task → From an integration → GitHub: one that follows an issue or
 * pull request, or one that opens a new issue. Undefined for a task written here.
 */
function useExternal(): {
  readonly mode: ExternalMode | undefined;
  readonly platform: TaskPlatform;
} {
  const location = useLocation();
  const state = location.state as NewTaskState | null;
  return { mode: state?.mode, platform: state?.platform ?? 'github' };
}

/**
 * Route `new` under a tasks view, and `new-task` under a ticket page with the ticket linked (design §3.3). From a
 * list the new task opens over it; from a ticket the dialog closes back to the ticket and its Tasks card. Opened to
 * follow a GitHub issue, it is that dialog instead: the link in place of a title and a description.
 */
export default function NewTaskPage(): ReactElement {
  const { t } = useTranslation();
  const { mode, platform } = useExternal();
  const copy = usePlatformCopy(platform);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  // Created: nothing is unsaved any more, even while the form re-renders on its way out.
  const savedRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  return (
    <RouteDialog
      title={
        mode === 'follow'
          ? copy.followTitle
          : mode === 'open'
            ? copy.openTitle
            : t('tasks.form.newTitle')
      }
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
  readonly issue?: string;
  readonly repo?: string;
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

  // A next step on the ticket's Agent card may say what to call it (`state.title`); the assistant's draft also what it
  // says (`state.description`). Read once, as the dialog opens; the person checks and changes them before Create.
  const given = fromTicket ? (location.state as NewTaskState | null) : null;
  const [title, setTitle] = useState(() =>
    typeof given?.title === 'string' ? given.title : '',
  );
  const [description, setDescription] = useState(() =>
    typeof given?.description === 'string' ? given.description : '',
  );
  const drafted = given?.drafted === true;
  // Opened to follow a GitHub issue: the task's words are the issue's, so only its link is asked for.
  const { mode, platform } = useExternal();
  const following = mode === 'follow';
  const [issueUrl, setIssueUrl] = useState('');
  // Opened to open a new issue: the task's words go to GitHub, in this repository, the default one unless changed.
  const opening = mode === 'open';
  // GitHub's API takes no files with a new issue; Linear's does, uploaded there.
  const noFiles = opening && !platformTakesFiles(platform);
  const platforms = useListData<{ data: readonly TaskExternalPlatform[] }>(
    'taskExternalPlatforms',
    { active: opening || following },
  );
  const defaultRepo =
    platforms.data?.data.find((entry) => entry.platform === platform)
      ?.defaultRepo ?? null;
  // Its words, with an example of an issue's ID in the default team.
  const copy = usePlatformCopy(platform, defaultRepo);
  const [repoTyped, setRepoTyped] = useState<string>();
  const repo = repoTyped ?? defaultRepo ?? '';
  // Who the new issue is given to on the platform, among the container's people; another container starts it over.
  const [assignee, setAssignee] = useState<ExternalAssignee | null>(null);
  // The task that already follows the pasted issue: named, and from a ticket offered to link instead.
  const [taken, setTaken] = useState<{
    readonly id: string;
    readonly number: number;
    /** Already on the ticket this dialog was opened from. */
    readonly onTicket: boolean;
  }>();
  const [linkingTaken, setLinkingTaken] = useState(false);
  const [tickets, setTickets] = useState<readonly CodedOption[]>(() =>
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
    issueUrl.trim() !== '' ||
      repoTyped !== undefined ||
      assignee !== null ||
      title.trim() !== '' ||
      description.trim() !== '' ||
      due.date !== undefined ||
      due.time !== '' ||
      pending.items.length > 0 ||
      tickets.some((ticket) => ticket.id !== fromTicket?.id) ||
      (fromTicket !== undefined && tickets.length === 0),
  );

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
  const ownerError = (value: Named | null): string | undefined =>
    value ? undefined : t('tasks.form.ownerRequired');
  const issueError = (value: string): string | undefined =>
    value.trim() ? undefined : t('tasks.form.issueRequired');
  const repoError = (value: string): string | undefined =>
    isContainer(platform, value) ? undefined : copy.repoInvalid;
  // A task that follows an issue takes its title and description from it, so only the link is asked for.
  const check = (next: {
    issue?: string;
    repo?: string;
    title?: string;
    description?: string;
    owner?: Named | null;
    due?: DueValue;
  }): Errors => ({
    ...(following
      ? { issue: issueError(next.issue ?? issueUrl) }
      : {
          title: titleError(next.title ?? title),
          description: descriptionError(next.description ?? description),
          ...(opening ? { repo: repoError(next.repo ?? repo) } : {}),
        }),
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
    if (pending.blocking && !following && !noFiles) return;
    const found = again ? {} : check({});
    const dueRead = again ? { iso: again.dueAt } : readDue(due, t);
    if (
      found.issue ||
      found.repo ||
      found.title ||
      found.description ||
      found.owner ||
      'errors' in dueRead
    ) {
      setErrors(found);
      setChecking(true);
      // Focus goes to the first field with an error (T3.3).
      const first = found.issue
        ? `${FORM_ID}-issue`
        : found.title
          ? `${FORM_ID}-title`
          : found.description
            ? `${FORM_ID}-description`
            : found.repo
              ? `${FORM_ID}-repo`
              : found.owner
                ? `${FORM_ID}-owner`
                : `${FORM_ID}-due`;
      document.getElementById(first)?.focus();
      return;
    }
    const inline = inlineFileIds(description);
    const fileIds = pending.ids.filter((id) => inline.has(id));
    const linked = {
      ownerId: owner?.id ?? '',
      dueAt: dueRead.iso,
      ...(tickets.length > 0
        ? { ticketIds: tickets.map((ticket) => ticket.id) }
        : {}),
    };
    const json: NewTaskInput =
      again ??
      (following
        ? {
            externalUrl: issueUrl.trim(),
            externalPlatform: platform,
            ...linked,
          }
        : opening
          ? {
              // Only the words go where the platform takes no files.
              title: title.trim(),
              description: description.trim() ? description : null,
              externalRepo: repo.trim(),
              externalPlatform: platform,
              ...(assignee ? { externalAssignee: assignee.id } : {}),
              ...linked,
              ...(fileIds.length > 0 && !noFiles ? { fileIds } : {}),
            }
          : {
              title: title.trim(),
              description: description.trim() ? description : null,
              ...linked,
              ...(fileIds.length > 0 ? { fileIds } : {}),
            });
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
      // Another task follows it: say which, and whether it is on this ticket already.
      const follower =
        reason === 'EXTERNAL_ALREADY_LINKED' ? followingTask(error) : undefined;
      if (follower) {
        let onTicket = false;
        if (fromTicket)
          try {
            const linked = await api.request<{ data: TaskSummary[] }>({
              path: `tickets/${encodeURIComponent(fromTicket.id)}/tasks`,
            });
            onTicket = linked.data.some((task) => task.id === follower.id);
          } catch {
            // Not knowing, the link is offered: linking twice changes nothing.
          }
        // Not a mistake in the link: there is a task for it already, said plainly with what to do instead.
        setTaken({ ...follower, onTicket });
        setErrors({});
        return;
      }
      // Opening an issue: what GitHub said about the repository, under it.
      if (
        opening &&
        reason !== undefined &&
        (EXTERNAL_REASONS.has(reason) ||
          (reason === 'INVALID_INPUT' && fields.includes('externalRepo')))
      ) {
        setErrors({
          repo: reason.endsWith('_NOT_FOUND')
            ? copy.repoNotFound
            : reason === 'INVALID_INPUT'
              ? copy.repoInvalid
              : t(`tasks.external.errors.${reason}`),
        });
        document.getElementById(`${FORM_ID}-repo`)?.focus();
        return;
      }
      // What GitHub or the link said, under the link.
      if (
        reason !== undefined &&
        (EXTERNAL_REASONS.has(reason) ||
          (reason === 'INVALID_INPUT' && fields.includes('externalUrl')))
      ) {
        setErrors({ issue: t(`tasks.external.errors.${reason}`) });
        document.getElementById(`${FORM_ID}-issue`)?.focus();
        return;
      }
      if (reason === 'TICKET_INVALID' || reason === 'TICKET_HANDLE_DENIED') {
        // The ticket it names stays chosen, for the person to take out: the rest of the form is still good.
        const refused = tickets.find((ticket) =>
          unreachableTickets(error).includes(ticket.id),
        );
        const number = refused?.code;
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
              title: titleError(title) ?? t('tasks.form.titleRequired'),
            }
          : {}),
        ...(fields.includes('description')
          ? {
              description:
                descriptionError(description) ??
                t('support.nameTooLong', nameLimit(REQUEST_TEXT_MAX)),
            }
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

  /** The task that already follows the issue, linked to this ticket in place of a new one. */
  async function linkTaken(task: { readonly id: string }): Promise<void> {
    if (!fromTicket) return;
    setLinkingTaken(true);
    try {
      const linked = await api.request<{ data: TaskSummary }>({
        path: `tickets/${encodeURIComponent(fromTicket.id)}/tasks/${encodeURIComponent(task.id)}`,
        method: 'PUT',
      });
      createdRef.current = true;
      onDone();
      toaster.show({
        type: 'success',
        title: t('tickets.tasks.linked', {
          number: t('tasks.numberLabel', { number: linked.data.number }),
          title: linked.data.title,
        }),
      });
      context.reload();
      await close();
      context.focusTask?.(task.id);
    } catch (error: unknown) {
      setFailure({
        kind: 'message',
        message:
          statusOf(error) === 403
            ? t('tasks.error.ticketDenied')
            : t('tickets.tasks.linkFailed'),
      });
    } finally {
      setLinkingTaken(false);
    }
  }

  async function opened(created: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
  }): Promise<void> {
    createdRef.current = true;
    onDone();
    toaster.show({
      type: 'success',
      title: t('tasks.created', {
        number: t('tasks.numberLabel', { number: created.number }),
        title: created.title,
      }),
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
    // Its title is the issue's, which this form never saw: sending again with the same key is safe.
    if (input.title === undefined) return 'notFound';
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
        {/* The assistant wrote these words: nothing exists until Create, and they are the person's to check. */}
        {drafted && !following ? (
          <Alert>
            <SparklesIcon className='text-(--ai)' />
            <AlertDescription>{t('tasks.form.drafted')}</AlertDescription>
          </Alert>
        ) : null}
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
              toOption={(row: TicketOption) => ticketOption(row, format)}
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
        {following ? (
          <Field data-invalid={errors.issue ? true : undefined} data-wide>
            <FieldLabel htmlFor={`${FORM_ID}-issue`}>
              {copy.linkLabel}
              <RequiredMark />
            </FieldLabel>
            <Input
              id={`${FORM_ID}-issue`}
              value={issueUrl}
              autoComplete='off'
              aria-required='true'
              aria-invalid={errors.issue ? true : undefined}
              placeholder={copy.linkPlaceholder}
              onChange={(event) => {
                setIssueUrl(event.target.value);
                setTaken(undefined);
                recheck({ issue: event.target.value });
              }}
            />
            {errors.issue ? (
              <FieldError>{errors.issue}</FieldError>
            ) : taken ? (
              <div
                role='status'
                className='flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-tint px-3 py-2 text-sm'
              >
                {t('tasks.form.alreadyFollowed', {
                  number: t('tasks.numberLabel', { number: taken.number }),
                })}
                {fromTicket ? (
                  taken.onTicket ? (
                    <> {t('tasks.form.takenOnTicket')}</>
                  ) : (
                    <Button
                      type='button'
                      variant='outline'
                      size='xs'
                      className='ml-auto bg-background'
                      disabled={linkingTaken}
                      onClick={() => void linkTaken(taken)}
                    >
                      {t('tasks.form.linkTaken', {
                        number: t('tasks.numberLabel', {
                          number: taken.number,
                        }),
                      })}
                    </Button>
                  )
                ) : null}
              </div>
            ) : (
              <FieldDescription>{copy.followHint}</FieldDescription>
            )}
          </Field>
        ) : null}
        {following ? null : (
          <>
            <Field data-invalid={errors.title ? true : undefined} data-wide>
              <NameLabel
                htmlFor={`${FORM_ID}-title`}
                max={TICKET_TITLE_MAX}
                value={title}
              >
                {t('tasks.fields.title')}
                <RequiredMark />
              </NameLabel>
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
                // A new issue on a platform that takes no files (GitHub's API) offers none to add.
                pending={noFiles ? undefined : pending}
                filesRefused={noFiles ? copy.openNoFiles : undefined}
                invalid={Boolean(errors.description)}
                onChange={(next) => {
                  setDescription(next);
                  recheck({ description: next });
                }}
              />
              {noFiles ? null : (
                <>
                  <AttachFilesField pending={pending} hideButton hideDone />
                  {sendBlockedReason(pending, t) ? (
                    <FieldDescription>
                      {sendBlockedReason(pending, t)}
                    </FieldDescription>
                  ) : null}
                </>
              )}
              {errors.description ? (
                <FieldError>{errors.description}</FieldError>
              ) : null}
            </Field>
            {opening ? (
              <Field data-invalid={errors.repo ? true : undefined}>
                <FieldLabel htmlFor={`${FORM_ID}-repo`}>
                  {copy.createLabel}
                  <RequiredMark />
                </FieldLabel>
                <RepoField
                  platform={platform}
                  id={`${FORM_ID}-repo`}
                  value={repo}
                  required
                  invalid={Boolean(errors.repo)}
                  placeholder={copy.createPlaceholder}
                  onChange={(value) => {
                    setRepoTyped(value);
                    if (value.trim() !== repo.trim()) setAssignee(null);
                    recheck({ repo: value });
                  }}
                />
                {errors.repo ? <FieldError>{errors.repo}</FieldError> : null}
              </Field>
            ) : null}
            {opening ? (
              <Field>
                <FieldLabel htmlFor={`${FORM_ID}-assignee`}>
                  {t('tasks.form.assignee', { platform: copy.name })}
                </FieldLabel>
                <AssigneeField
                  id={`${FORM_ID}-assignee`}
                  platform={platform}
                  container={repo}
                  value={assignee}
                  onChange={setAssignee}
                />
              </Field>
            ) : null}
          </>
        )}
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
