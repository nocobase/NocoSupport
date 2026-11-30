import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { PlusIcon } from 'lucide-react';
import {
  type KeyboardEvent,
  type ReactElement,
  useEffect,
  useRef,
  useState,
} from 'react';

import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { NameCounter } from '../name-input.js';
import {
  nameLimit,
  nameWidth,
  REQUEST_TEXT_MAX,
  TICKET_TITLE_MAX,
} from '../name-width.js';
import { AttachFilesField } from '../attachments/attach-files-field.js';
import { DescriptionEditor } from '../attachments/description-editor.js';
import { sendBlockedReason } from '../attachments/drop.js';
import { inlineFileIds } from '../attachments/inline-files.js';
import { usePendingFiles } from '../attachments/use-pending-files.js';
import {
  EXTERNAL_REASONS,
  followingTask,
  reasonOf,
  statusOf,
  unattachableFiles,
} from '../errors.js';
import { personMark } from '../option-marks.js';
import { RemoteMultiPicker, RemotePicker } from '../remote-picker.js';
import { useNow } from '../tickets/columns.js';
import { useTicketFormat } from '../tickets/format.js';
import type { Named } from '../types.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { type DueErrors, type DueValue, readDue } from './due.js';
import { DuePicker } from './due-input.js';
import { TaskMark } from './task-mark.js';
import { ticketOption } from './ticket-option.js';
import type { TaskExternalPlatform, TicketOption } from './types.js';
import { RepoField } from '../github/repo-field.js';
import { type ExternalMode, FromIntegrationMenu } from './add-task-menu.js';
import { AssigneeField, type ExternalAssignee } from './assignee-field.js';
import {
  isContainer,
  platformTakesFiles,
  type TaskPlatform,
  usePlatformCopy,
} from './platform-copy.js';
import { PlatformMark } from './task-source.js';

const FORM_ID = 'task-quick-create';

interface NewTaskInput {
  /** Absent when the task follows an issue: then it is the issue's. */
  readonly title?: string;
  readonly description?: string | null;
  readonly externalUrl?: string;
  readonly externalRepo?: string;
  readonly externalPlatform?: string;
  /** The person on the platform a new issue is given to, by their id there. */
  readonly externalAssignee?: string;
  readonly ownerId: string;
  readonly dueAt: string | null;
  readonly ticketIds?: readonly string[];
  readonly fileIds?: readonly string[];
}

/**
 * New task at the head of the list: clicked, the line opens in place for a title, a description, an owner, a due time and
 * tickets, and Enter in the title creates it, ready for the next one. From an integration → GitHub opens it the same way
 * for a link to an issue or a pull request, whose words the task then takes, or for a new issue: a title and a
 * description that go to GitHub, in a repository beside the owner.
 */
export function QuickCreateTask({
  onChanged,
}: {
  /** A task may have been created: the list reads again. */
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState<
    | { readonly mode: 'write' }
    | { readonly mode: ExternalMode; readonly platform: TaskPlatform }
    | null
  >(null);
  // Each new task starts from a fresh form.
  const [round, setRound] = useState(0);
  if (!open)
    return (
      // New task, and right after it adding one from an integration, the two ways to start one.
      <div className='-mx-4 sm:-mx-6 flex h-12 shrink-0 items-center gap-1 border-b border-b-border px-4 sm:px-6 md:-mx-8 md:px-8'>
        <Button
          variant='ghost'
          // Drawn as From an integration is; pulled left by its padding so the plus stays on the rows' left edge.
          className='-ml-2 font-medium text-muted-foreground hover:bg-tint aria-expanded:bg-tint'
          onClick={() => setOpen({ mode: 'write' })}
        >
          <PlusIcon data-icon='inline-start' />
          {t('tasks.new')}
        </Button>
        <FromIntegrationMenu
          onPick={(platform, mode) => setOpen({ mode, platform })}
        />
      </div>
    );
  return (
    <QuickCreateForm
      key={`${open.mode}-${'platform' in open ? open.platform : ''}-${round}`}
      following={open.mode === 'follow'}
      opening={open.mode === 'open'}
      platform={'platform' in open ? open.platform : 'github'}
      onChanged={onChanged}
      onCreated={() => setRound((current) => current + 1)}
      onClose={() => setOpen(null)}
    />
  );
}

function QuickCreateForm({
  following,
  opening,
  platform,
  onChanged,
  onCreated,
  onClose,
}: {
  /** For a link to an issue in place of a title and a description. */
  readonly following: boolean;
  /** For a new issue: the title and the description go there, with no files. */
  readonly opening: boolean;
  /** Where the issue is, or goes. */
  readonly platform: TaskPlatform;
  readonly onChanged: () => void;
  readonly onCreated: () => void;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  // GitHub's API takes no files with a new issue; Linear's does, uploaded there.
  const noFiles = opening && !platformTakesFiles(platform);
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const now = useNow();
  const { session } = useAuthentication();
  const linkTickets = useCan({
    resource: { type: 'composite', id: 'support.tickets' },
    action: 'handle',
  });
  const outcome = usePendingOutcome<NewTaskInput>(
    `${session?.user.id}:support:${FORM_ID}`,
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  // The repository a new issue goes to: the default one unless changed.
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
  // Who the new issue is given to on its platform; a changed container lists other people.
  const [assignee, setAssignee] = useState<ExternalAssignee | null>(null);
  // Everyone starts as the owner of what they create (design §3.3), until they pick another.
  const [picked, setPicked] = useState<{ readonly owner: Named | null }>();
  const me = session
    ? { id: session.user.id, name: session.user.name ?? '' }
    : null;
  const owner = picked ? picked.owner : me;
  const [due, setDue] = useState<DueValue>({ date: undefined, time: '' });
  const [dueErrors, setDueErrors] = useState<DueErrors>({});
  const [tickets, setTickets] = useState<readonly Named[]>([]);
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const showError = (message: string): void => {
    toaster.show({ type: 'error', title: message });
  };
  const pending = usePendingFiles({
    kind: 'staff',
    onSessionExpired: () => showError(t('status.sessionExpired')),
  });
  // Closed without creating, the uploads go (best effort; the server's cleanup collects the rest).
  const createdRef = useRef(false);
  const discardRef = useRef(pending.discard);
  useEffect(() => {
    discardRef.current = pending.discard;
  });
  useEffect(
    () => () => {
      if (!createdRef.current) discardRef.current();
    },
    [],
  );

  // A result left unknown holds its operation key for the same input, which Enter sends again safely. Anything changed,
  // or leaving, is a new operation: the list was reloaded after the failure, so whether the first landed is there to see.
  function letGoOfUnknown(): void {
    if (outcome.unknown) outcome.release('not-committed');
  }

  function close(): void {
    letGoOfUnknown();
    onClose();
  }

  async function create(): Promise<void> {
    const shown = title.trim();
    if (saving || (pending.blocking && !following && !noFiles)) return;
    if (!shown) {
      titleRef.current?.focus();
      return;
    }
    // Held as a ticket's subject is, by width; a link to follow is not a title.
    if (!following && nameWidth(shown) > TICKET_TITLE_MAX) {
      showError(t('support.nameTooLong', nameLimit(TICKET_TITLE_MAX)));
      titleRef.current?.focus();
      return;
    }
    // The description is held as a ticket's is; a link to follow has none.
    if (!following && nameWidth(description) > REQUEST_TEXT_MAX) {
      showError(t('support.nameTooLong', nameLimit(REQUEST_TEXT_MAX)));
      return;
    }
    if (opening && !isContainer(platform, repo)) {
      showError(copy.repoInvalid);
      document.getElementById(`${FORM_ID}-repo`)?.focus();
      return;
    }
    if (!owner) {
      showError(t('tasks.form.ownerRequired'));
      return;
    }
    const dueRead = readDue(due, t);
    if ('errors' in dueRead) {
      setDueErrors(dueRead.errors);
      return;
    }
    setDueErrors({});
    const inline = inlineFileIds(description);
    const fileIds = pending.ids.filter((id) => inline.has(id));
    const linked = {
      ownerId: owner.id,
      dueAt: dueRead.iso,
      ...(tickets.length > 0
        ? { ticketIds: tickets.map((ticket) => ticket.id) }
        : {}),
    };
    const json: NewTaskInput = following
      ? { externalUrl: shown, externalPlatform: platform, ...linked }
      : opening
        ? {
            // Only the words go where the platform takes no files.
            title: shown,
            description: description.trim() ? description : null,
            externalRepo: repo.trim(),
            externalPlatform: platform,
            ...(assignee ? { externalAssignee: assignee.id } : {}),
            ...linked,
            ...(fileIds.length > 0 && !noFiles ? { fileIds } : {}),
          }
        : {
            title: shown,
            description: description.trim() ? description : null,
            ...linked,
            ...(fileIds.length > 0 ? { fileIds } : {}),
          };
    if (JSON.stringify(outcome.original?.input) !== JSON.stringify(json))
      letGoOfUnknown();
    setSaving(true);
    try {
      const created = await outcome.run(json, (key) =>
        api.request<{
          data: { readonly number: number; readonly title: string };
        }>({
          path: 'tasks',
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          json,
        }),
      );
      if (created === undefined) return;
      createdRef.current = true;
      toaster.show({
        type: 'success',
        title: t('tasks.created', {
          number: t('tasks.numberLabel', { number: created.data.number }),
          title: created.data.title,
        }),
      });
      onCreated();
    } catch (error: unknown) {
      const reason = reasonOf(error);
      const status = statusOf(error);
      const follower =
        reason === 'EXTERNAL_ALREADY_LINKED' ? followingTask(error) : undefined;
      if (follower) {
        showError(
          t('tasks.form.alreadyFollowed', {
            number: t('tasks.numberLabel', { number: follower.number }),
          }),
        );
      } else if (
        reason !== undefined &&
        (EXTERNAL_REASONS.has(reason) || reason === 'INVALID_INPUT')
      ) {
        // A new issue's repository GitHub does not show is said as one.
        showError(
          opening && reason.endsWith('_NOT_FOUND')
            ? copy.repoNotFound
            : opening && reason === 'INVALID_INPUT'
              ? copy.repoInvalid
              : t(`tasks.external.errors.${reason}`),
        );
      } else if (reason === 'FILE_NOT_ATTACHABLE') {
        pending.markNotAttachable(unattachableFiles(error));
      } else if (reason === 'TOO_MANY_ATTACHMENTS') {
        showError(
          t('attachments.tooManyOnSend', {
            max: pending.policy?.maxFiles ?? pending.items.length,
          }),
        );
      } else if (reason === 'OWNER_INVALID') {
        showError(t('support.ownerInvalid'));
      } else if (reason === 'TICKET_INVALID') {
        showError(t('tasks.error.ticketNotFound'));
      } else if (reason === 'TICKET_HANDLE_DENIED') {
        showError(t('tasks.error.ticketDenied'));
      } else if (status === 401) {
        showError(t('status.sessionExpired'));
      } else if (status === 403) {
        showError(t('support.error.forbidden'));
      } else {
        showError(t('tasks.form.createFailed'));
      }
    } finally {
      setSaving(false);
      onChanged();
      titleRef.current?.focus();
    }
  }

  function escape(): void {
    // Only a title is little to lose; with more written, Cancel says so on purpose.
    const more =
      description.trim() !== '' ||
      pending.items.length > 0 ||
      tickets.length > 0 ||
      due.date !== undefined ||
      due.time !== '' ||
      picked !== undefined;
    if (!more) close();
  }

  function onTitleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    // Enter while an input method is composing picks its candidate; it does not send.
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      void create();
    } else if (event.key === 'Escape') {
      escape();
    }
  }

  const blocked = sendBlockedReason(pending, t);
  return (
    <div
      role='group'
      aria-label={
        following ? copy.followTitle : opening ? copy.openTitle : t('tasks.new')
      }
      className='-mx-4 sm:-mx-6 flex flex-col gap-2 border-b bg-tint px-4 sm:px-6 py-3 md:-mx-8 md:px-8'
    >
      <div className='flex min-h-7 items-center gap-3'>
        {following || opening ? (
          <PlatformMark
            platform={platform}
            className='size-4 shrink-0 text-muted-foreground'
          />
        ) : (
          <TaskMark done={false} />
        )}
        {/* Bare: the group is its frame, and the global focus ring of a field would draw a box inside it. 16px below md:
            a phone's browser zooms the page into a smaller field as it takes focus. */}
        <input
          ref={titleRef}
          autoFocus
          value={title}
          maxLength={following ? 1024 : 255}
          aria-label={following ? copy.linkLabel : t('tasks.fields.title')}
          placeholder={
            following
              ? copy.followPlaceholder
              : opening
                ? copy.openPlaceholder
                : t('tasks.quickCreate.placeholder')
          }
          className='min-w-0 flex-1 bg-transparent text-base font-medium md:text-sm outline-none placeholder:font-normal placeholder:text-muted-foreground'
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={onTitleKeyDown}
        />
        {/* How much of the title's limit is used, once past it, as the full form shows it beside the label. */}
        {following ? null : (
          <NameCounter max={TICKET_TITLE_MAX} value={title} />
        )}
      </div>
      {/* On the group's tint, every field keeps the white a field has on the page. */}
      <div className='flex min-w-0 flex-col gap-2 pl-7 [&_[data-slot=combobox-chips]]:bg-background [&_[data-slot=input-group]]:bg-background [&_[data-slot=rich-text-editor]]:bg-background'>
        {following ? (
          // Its words are the issue's: no description to write, and what stays here said once.
          <p className='text-xs text-muted-foreground'>{copy.followHint}</p>
        ) : (
          <>
            <DescriptionEditor
              id={`${FORM_ID}-description`}
              label={t('tasks.fields.description')}
              placeholder={t('tasks.quickCreate.descriptionPlaceholder')}
              value={description}
              // A new issue on a platform that takes no files (GitHub's API) offers none to add.
              pending={noFiles ? undefined : pending}
              filesRefused={noFiles ? copy.openNoFiles : undefined}
              compact
              onChange={setDescription}
              onSubmit={() => void create()}
              onEscape={escape}
            />
            <NameCounter
              max={REQUEST_TEXT_MAX}
              value={description}
              className='self-end'
            />
            {noFiles ? null : (
              <>
                <AttachFilesField pending={pending} hideButton hideDone />
                {blocked ? (
                  <p className='text-xs text-muted-foreground'>{blocked}</p>
                ) : null}
              </>
            )}
          </>
        )}
        <div className='flex flex-wrap items-start gap-2'>
          {opening ? (
            <div className='w-full sm:w-52'>
              <label htmlFor={`${FORM_ID}-repo`} className='sr-only'>
                {copy.createLabel}
              </label>
              <RepoField
                id={`${FORM_ID}-repo`}
                platform={platform}
                value={repo}
                className='bg-background'
                placeholder={copy.createPlaceholder}
                onChange={(value) => {
                  setRepoTyped(value);
                  if (value.trim() !== repo.trim()) setAssignee(null);
                }}
              />
            </div>
          ) : null}
          {opening ? (
            <div className='w-full sm:w-44'>
              <label htmlFor={`${FORM_ID}-assignee`} className='sr-only'>
                {t('tasks.form.assignee', { platform: copy.name })}
              </label>
              <AssigneeField
                id={`${FORM_ID}-assignee`}
                platform={platform}
                container={repo}
                value={assignee}
                className='bg-background'
                placeholder={t('tasks.form.assignee', { platform: copy.name })}
                onChange={setAssignee}
              />
            </div>
          ) : null}
          <div className='w-full sm:w-44'>
            <label htmlFor={`${FORM_ID}-owner`} className='sr-only'>
              {t('tasks.fields.owner')}
            </label>
            <RemotePicker
              id={`${FORM_ID}-owner`}
              name='owner'
              path='supportAssignees'
              mark={personMark}
              value={owner}
              placeholder={t('tasks.owner.placeholder')}
              onChange={(value) => setPicked({ owner: value })}
            />
          </div>
          <div className='w-full sm:w-52'>
            <label htmlFor={`${FORM_ID}-due`} className='sr-only'>
              {t('tasks.fields.dueAt')}
            </label>
            <DuePicker
              id={`${FORM_ID}-due`}
              value={due}
              errors={dueErrors}
              now={now}
              onChange={(value) => {
                setDue(value);
                setDueErrors({});
              }}
            />
          </div>
          {linkTickets.can ? (
            <div className='w-full min-w-0 sm:w-auto sm:min-w-56 sm:flex-1'>
              <RemoteMultiPicker
                id={`${FORM_ID}-tickets`}
                path='taskTicketOptions'
                value={tickets}
                placeholder={t('tasks.quickCreate.ticketPlaceholder')}
                aria-label={t('tasks.form.linkedTicket')}
                toOption={(row: TicketOption) => ticketOption(row, format)}
                onChange={setTickets}
              />
            </div>
          ) : null}
          {/* At the top of the row with the fields, beside the first line of the tickets as they grow. */}
          <div className='ml-auto flex shrink-0 items-center gap-2 self-start'>
            <Button
              type='button'
              variant='ghost'
              disabled={saving}
              onClick={close}
            >
              {t('actions.cancel')}
            </Button>
            <Button
              type='button'
              disabled={saving || (pending.blocking && !following && !noFiles)}
              onClick={() => void create()}
            >
              {saving ? <Spinner data-icon='inline-start' /> : null}
              {t('actions.create')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
