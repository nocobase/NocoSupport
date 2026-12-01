import {
  ApiClientError,
  useApiClient,
  useService,
  useToaster,
} from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Loader2Icon, PlusIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { Badge } from '../components/ui/badge.js';
import { Button } from '../components/ui/button.js';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog.js';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '../components/ui/field.js';
import { Input } from '../components/ui/input.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select.js';
import { Switch } from '../components/ui/switch.js';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table.js';

import { CONNECTIONS_NS, CONNECTIONS_SETTINGS } from '../constants.js';
import {
  connectionFormsToken,
  type ConnectionFormDefinition,
  type ConnectionSecretsDraft,
} from '../registry.js';
import type {
  ConnectionPlatformView,
  ConnectionRunView,
  ConnectionView,
} from '../types.js';

type T = (key: string, options?: Record<string, unknown>) => string;

function reasonOf(error: unknown): string | undefined {
  return error instanceof ApiClientError ? error.reason : undefined;
}

function statusOf(error: unknown): number | undefined {
  return error instanceof ApiClientError ? error.status : undefined;
}

/** A time in the interface's language, not the browser's. */
function formatTime(value: string | null, locale: string): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

function useLoad<TData>(load: () => Promise<TData>) {
  const [state, setState] = useState<{
    readonly data?: TData;
    readonly error?: unknown;
  }>({});
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    load().then(
      (data) => {
        if (active) setState({ data });
      },
      (error: unknown) => {
        if (active) setState({ error });
      },
    );
    return () => {
      active = false;
    };
  }, [load, version]);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { ...state, reload };
}

/** Route `/settings/platform-connections`: every connection to an external platform, its state, runs and test. */
export default function ConnectionsPage(): ReactElement {
  const { t } = useTranslation(CONNECTIONS_NS);
  const api = useApiClient();
  const forms = useService(connectionFormsToken);
  const manage = useCan({
    resource: { type: 'settings', id: CONNECTIONS_SETTINGS },
    action: 'manage',
  });
  const loadConnections = useCallback(
    () => api.request<{ data: ConnectionView[] }>({ path: 'connections' }),
    [api],
  );
  const loadPlatforms = useCallback(
    () =>
      api.request<{ data: ConnectionPlatformView[] }>({
        path: 'connections/platforms',
      }),
    [api],
  );
  const connections = useLoad(loadConnections);
  const platforms = useLoad(loadPlatforms);
  const [editing, setEditing] = useState<
    | { readonly mode: 'create' }
    | { readonly mode: 'edit'; readonly connection: ConnectionView }
    | null
  >(null);
  const [runsOf, setRunsOf] = useState<ConnectionView | null>(null);
  const [deleting, setDeleting] = useState<ConnectionView | null>(null);

  // A platform can be added when its server side is registered and a form for it is.
  const creatable = useMemo(
    () =>
      (platforms.data?.data ?? [])
        .map((platform) => forms.get(platform.id))
        .filter((form): form is ConnectionFormDefinition => Boolean(form)),
    [forms, platforms.data],
  );
  const titleOf = useCallback(
    (platform: string) => {
      const form = forms.get(platform);
      return form ? t(form.title.key, { ns: form.title.ns }) : platform;
    },
    [forms, t],
  );

  return (
    <div className='flex flex-col gap-6 p-4 md:p-6'>
      <header className='flex flex-wrap items-start justify-between gap-4'>
        <div className='flex min-w-0 flex-col gap-1'>
          <h1 className='text-xl font-semibold'>{t('page.title')}</h1>
          <p className='text-sm text-muted-foreground'>
            {t('page.description')}
          </p>
        </div>
        {manage.can && creatable.length > 0 ? (
          <Button onClick={() => setEditing({ mode: 'create' })}>
            <PlusIcon data-icon='inline-start' />
            {t('page.add')}
          </Button>
        ) : null}
      </header>
      {connections.error ? (
        <div
          role='alert'
          className='flex flex-wrap items-center gap-3 rounded-lg border p-4 text-sm'
        >
          <span>{t('page.loadFailed')}</span>
          <Button variant='outline' size='sm' onClick={connections.reload}>
            {t('actions.retry')}
          </Button>
        </div>
      ) : !connections.data ? (
        <div className='flex items-center gap-2 text-sm text-muted-foreground'>
          <Loader2Icon className='size-4 animate-spin' />
          {t('page.loading')}
        </div>
      ) : connections.data.data.length === 0 ? (
        <p className='rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground'>
          {t('page.empty')}
        </p>
      ) : (
        <>
          {/* A phone reads one card per connection, as the application's other lists do. */}
          <ul className='flex flex-col gap-3 md:hidden'>
            {connections.data.data.map((connection) => (
              <ConnectionRow
                key={connection.id}
                layout='card'
                connection={connection}
                platformTitle={titleOf(connection.platform)}
                editable={manage.can}
                onChanged={connections.reload}
                onEdit={() => setEditing({ mode: 'edit', connection })}
                onRuns={() => setRunsOf(connection)}
                onDelete={() => setDeleting(connection)}
              />
            ))}
          </ul>
          <div className='hidden overflow-x-auto rounded-lg border md:block'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('columns.name')}</TableHead>
                  <TableHead>{t('columns.platform')}</TableHead>
                  <TableHead>{t('columns.state')}</TableHead>
                  <TableHead>{t('columns.lastError')}</TableHead>
                  <TableHead>{t('columns.checkedAt')}</TableHead>
                  <TableHead className='text-right'>
                    {t('columns.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {connections.data.data.map((connection) => (
                  <ConnectionRow
                    key={connection.id}
                    layout='row'
                    connection={connection}
                    platformTitle={titleOf(connection.platform)}
                    editable={manage.can}
                    onChanged={connections.reload}
                    onEdit={() => setEditing({ mode: 'edit', connection })}
                    onRuns={() => setRunsOf(connection)}
                    onDelete={() => setDeleting(connection)}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
      {editing ? (
        <ConnectionDialog
          key={editing.mode === 'edit' ? editing.connection.id : 'new'}
          mode={editing.mode}
          connection={editing.mode === 'edit' ? editing.connection : null}
          creatable={creatable}
          form={
            editing.mode === 'edit'
              ? forms.get(editing.connection.platform)
              : undefined
          }
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            connections.reload();
          }}
        />
      ) : null}
      {runsOf ? (
        <RunsDialog connection={runsOf} onClose={() => setRunsOf(null)} />
      ) : null}
      {deleting ? (
        <DeleteDialog
          connection={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null);
            connections.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function StateBadge({
  connection,
  t,
}: {
  readonly connection: ConnectionView;
  readonly t: T;
}): ReactElement {
  if (!connection.enabled)
    return <Badge variant='outline'>{t('state.disabled')}</Badge>;
  if (connection.state === 'ok')
    return <Badge variant='secondary'>{t('state.ok')}</Badge>;
  if (connection.state === 'error')
    return <Badge variant='destructive'>{t('state.error')}</Badge>;
  return <Badge variant='outline'>{t('state.off')}</Badge>;
}

function ConnectionRow({
  layout,
  connection,
  platformTitle,
  editable,
  onChanged,
  onEdit,
  onRuns,
  onDelete,
}: {
  readonly layout: 'row' | 'card';
  readonly connection: ConnectionView;
  readonly platformTitle: string;
  readonly editable: boolean;
  readonly onChanged: () => void;
  readonly onEdit: () => void;
  readonly onRuns: () => void;
  readonly onDelete: () => void;
}): ReactElement {
  const { t, i18n } = useTranslation(CONNECTIONS_NS);
  const api = useApiClient();
  const toaster = useToaster();
  const [testing, setTesting] = useState(false);
  // The server clears it on the next success; a pause that has just run out still shows until the list reloads.
  const paused = connection.state === 'error' ? connection.pausedUntil : null;

  async function test(): Promise<void> {
    setTesting(true);
    try {
      const { data } = await api.request<{
        data: { state: string; error: string | null };
      }>({
        path: `connections/${encodeURIComponent(connection.id)}/test`,
        method: 'POST',
      });
      if (data.state === 'succeeded')
        toaster.show({ type: 'success', title: t('test.succeeded') });
      else
        toaster.show({
          type: 'error',
          title:
            data.state === 'skipped' ? t('test.skipped') : t('test.failed'),
          ...(data.error ? { description: data.error } : {}),
        });
    } catch {
      toaster.show({ type: 'error', title: t('test.failed') });
    } finally {
      setTesting(false);
      onChanged();
    }
  }

  const platformCell = (
    <>
      {platformTitle}
      {connection.platformRegistered ? null : (
        <span className='ml-2 text-xs text-muted-foreground'>
          {t('page.platformMissing')}
        </span>
      )}
    </>
  );
  const stateCell = (
    <div className='flex flex-col items-start gap-1'>
      <StateBadge connection={connection} t={t} />
      {paused ? (
        <span className='text-xs text-muted-foreground'>
          {t('state.pausedUntil', { time: formatTime(paused, i18n.language) })}
        </span>
      ) : null}
    </div>
  );
  const actions = (
    <div className='flex justify-end gap-1'>
      {editable ? (
        <Button
          variant='outline'
          size='sm'
          disabled={testing || !connection.platformRegistered}
          onClick={() => void test()}
        >
          {testing ? (
            <Loader2Icon data-icon='inline-start' className='animate-spin' />
          ) : null}
          {t('actions.test')}
        </Button>
      ) : null}
      <Button variant='ghost' size='sm' onClick={onRuns}>
        {t('actions.runs')}
      </Button>
      {editable ? (
        <>
          <Button variant='ghost' size='sm' onClick={onEdit}>
            {t('actions.edit')}
          </Button>
          <Button
            variant='ghost'
            size='sm'
            className='text-destructive hover:text-destructive'
            onClick={onDelete}
          >
            {t('actions.delete')}
          </Button>
        </>
      ) : null}
    </div>
  );

  if (layout === 'card')
    return (
      <li className='flex flex-col gap-3 rounded-lg border p-4'>
        <div className='flex items-start justify-between gap-3'>
          <div className='flex min-w-0 flex-col gap-0.5'>
            <span className='font-medium break-words'>{connection.name}</span>
            <span className='text-sm text-muted-foreground'>
              {platformCell}
            </span>
          </div>
          {stateCell}
        </div>
        <dl className='grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm'>
          <dt className='text-muted-foreground'>{t('columns.lastError')}</dt>
          <dd className='min-w-0 break-words'>{connection.lastError ?? '—'}</dd>
          <dt className='text-muted-foreground'>{t('columns.checkedAt')}</dt>
          <dd>{formatTime(connection.checkedAt, i18n.language)}</dd>
        </dl>
        <div className='flex flex-wrap gap-1 [&>div]:flex-wrap [&>div]:justify-start'>
          {actions}
        </div>
      </li>
    );

  return (
    <TableRow>
      <TableCell className='font-medium'>{connection.name}</TableCell>
      <TableCell>{platformCell}</TableCell>
      <TableCell>{stateCell}</TableCell>
      <TableCell className='max-w-80 truncate text-sm text-muted-foreground'>
        <span title={connection.lastError ?? undefined}>
          {connection.lastError ?? '—'}
        </span>
      </TableCell>
      <TableCell className='text-sm whitespace-nowrap text-muted-foreground'>
        {formatTime(connection.checkedAt, i18n.language)}
      </TableCell>
      <TableCell>{actions}</TableCell>
    </TableRow>
  );
}

function ConnectionDialog({
  mode,
  connection,
  creatable,
  form: editForm,
  onClose,
  onSaved,
}: {
  readonly mode: 'create' | 'edit';
  readonly connection: ConnectionView | null;
  readonly creatable: readonly ConnectionFormDefinition[];
  readonly form: ConnectionFormDefinition | undefined;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation(CONNECTIONS_NS);
  const api = useApiClient();
  const toaster = useToaster();
  const [platform, setPlatform] = useState<string | null>(
    connection?.platform ??
      (creatable.length === 1 ? (creatable[0]?.id ?? null) : null),
  );
  const form =
    mode === 'edit'
      ? editForm
      : creatable.find((candidate) => candidate.id === platform);
  const [name, setName] = useState(connection?.name ?? '');
  const [enabled, setEnabled] = useState(connection?.enabled ?? true);
  const [settings, setSettings] = useState<Readonly<Record<string, unknown>>>(
    connection?.settings ?? form?.defaultSettings ?? {},
  );
  const [secrets, setSecrets] = useState<ConnectionSecretsDraft>({});
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const [busy, setBusy] = useState(false);
  const titleOf = (definition: ConnectionFormDefinition) =>
    t(definition.title.key, { ns: definition.title.ns });

  async function save(): Promise<void> {
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = t('form.nameRequired');
    if (mode === 'create' && !form) next.platform = t('form.platformRequired');
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    try {
      const body = {
        name: name.trim(),
        enabled,
        ...(form ? { settings } : {}),
        ...(Object.keys(secrets).length > 0 ? { secrets } : {}),
      };
      if (mode === 'create')
        await api.request({
          path: 'connections',
          method: 'POST',
          json: { platform, ...body },
        });
      else
        await api.request({
          path: `connections/${encodeURIComponent(connection!.id)}`,
          method: 'PATCH',
          json: body,
        });
      toaster.show({ type: 'success', title: t('form.saved') });
      onSaved();
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      setErrors(
        reason === 'INVALID_SETTINGS'
          ? fieldErrors(failure, t('form.invalidSettings'))
          : {
              root:
                reason === 'SECRETS_NOT_CONFIGURED'
                  ? t('form.secretsNotConfigured')
                  : reason === 'SECRET_UNAVAILABLE'
                    ? t('form.secretUnavailable')
                    : statusOf(failure) === 403
                      ? t('form.forbidden')
                      : t('form.saveFailed'),
            },
      );
    } finally {
      setBusy(false);
    }
  }

  const PlatformForm = form?.Form;
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle>
            {mode === 'create' ? t('form.createTitle') : t('form.editTitle')}
          </DialogTitle>
          {form?.description ? (
            <DialogDescription>
              {t(form.description.key, { ns: form.description.ns })}
            </DialogDescription>
          ) : null}
        </DialogHeader>
        <form
          id='connection-form'
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <FieldGroup>
            {mode === 'create' ? (
              <Field data-invalid={Boolean(errors.platform)}>
                <FieldLabel htmlFor='connection-platform'>
                  {t('form.platform')}
                </FieldLabel>
                <Select
                  value={platform}
                  onValueChange={(value) => {
                    const id = typeof value === 'string' ? value : null;
                    setPlatform(id);
                    setSettings(
                      creatable.find((candidate) => candidate.id === id)
                        ?.defaultSettings ?? {},
                    );
                    setSecrets({});
                  }}
                >
                  <SelectTrigger id='connection-platform' className='w-full'>
                    <SelectValue>
                      {(value: string | null) => {
                        const chosen = creatable.find(
                          (candidate) => candidate.id === value,
                        );
                        return chosen ? (
                          titleOf(chosen)
                        ) : (
                          <span className='text-muted-foreground'>
                            {t('form.choosePlatform')}
                          </span>
                        );
                      }}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {creatable.map((candidate) => (
                      <SelectItem key={candidate.id} value={candidate.id}>
                        {titleOf(candidate)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError
                  errors={[
                    errors.platform ? { message: errors.platform } : undefined,
                  ]}
                />
              </Field>
            ) : null}
            <Field data-invalid={Boolean(errors.name)}>
              <FieldLabel htmlFor='connection-name'>
                {t('form.name')}
              </FieldLabel>
              <Input
                id='connection-name'
                value={name}
                disabled={busy}
                aria-invalid={errors.name ? true : undefined}
                onChange={(event) => setName(event.target.value)}
              />
              <FieldError
                errors={[errors.name ? { message: errors.name } : undefined]}
              />
            </Field>
            <Field orientation='horizontal'>
              <Switch
                id='connection-enabled'
                checked={enabled}
                disabled={busy}
                onCheckedChange={(checked) => setEnabled(checked)}
              />
              <FieldLabel htmlFor='connection-enabled'>
                {t('form.enabled')}
              </FieldLabel>
            </Field>
            {PlatformForm ? (
              <PlatformForm
                mode={mode}
                connection={connection}
                settings={settings}
                onSettingsChange={setSettings}
                secrets={secrets}
                onSecretsChange={setSecrets}
                secretsSet={connection?.secretsSet ?? []}
                errors={errors}
                disabled={busy}
              />
            ) : mode === 'edit' ? (
              <p className='text-sm text-muted-foreground'>
                {t('form.noForm')}
              </p>
            ) : null}
            {errors.root ? (
              <FieldError errors={[{ message: errors.root }]} />
            ) : null}
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant='outline' onClick={onClose} disabled={busy}>
            {t('actions.cancel')}
          </Button>
          <Button type='submit' form='connection-form' disabled={busy}>
            {busy ? (
              <Loader2Icon data-icon='inline-start' className='animate-spin' />
            ) : null}
            {t('actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The settings issues the server answered, keyed `settings.<path>`, with a summary for the form. */
function fieldErrors(
  failure: unknown,
  summary: string,
): Record<string, string> {
  const payload =
    failure instanceof ApiClientError
      ? (failure.payload as
          | {
              readonly error?: {
                readonly metadata?: {
                  readonly issues?: readonly {
                    readonly path?: string;
                    readonly message?: string;
                  }[];
                };
              };
            }
          | undefined)
      : undefined;
  const errors: Record<string, string> = { root: summary };
  for (const issue of payload?.error?.metadata?.issues ?? []) {
    if (issue.path && issue.message)
      errors[`settings.${issue.path}`] = issue.message;
  }
  return errors;
}

function RunsDialog({
  connection,
  onClose,
}: {
  readonly connection: ConnectionView;
  readonly onClose: () => void;
}): ReactElement {
  const { t, i18n } = useTranslation(CONNECTIONS_NS);
  const api = useApiClient();
  const load = useCallback(
    () =>
      api.request<{ data: ConnectionRunView[] }>({
        path: `connections/${encodeURIComponent(connection.id)}/runs`,
      }),
    [api, connection.id],
  );
  const runs = useLoad(load);
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-3xl'>
        <DialogHeader>
          <DialogTitle>
            {t('runs.title', { name: connection.name })}
          </DialogTitle>
          <DialogDescription>{t('runs.description')}</DialogDescription>
        </DialogHeader>
        {runs.error ? (
          <div role='alert' className='flex items-center gap-3 text-sm'>
            {t('runs.loadFailed')}
            <Button variant='outline' size='sm' onClick={runs.reload}>
              {t('actions.retry')}
            </Button>
          </div>
        ) : !runs.data ? (
          <Loader2Icon className='size-4 animate-spin' />
        ) : runs.data.data.length === 0 ? (
          <p className='text-sm text-muted-foreground'>{t('runs.empty')}</p>
        ) : (
          <div className='overflow-x-auto'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('runs.kind')}</TableHead>
                  <TableHead>{t('runs.state')}</TableHead>
                  <TableHead>{t('runs.startedAt')}</TableHead>
                  <TableHead>{t('runs.detail')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.data.data.map((run) => (
                  <TableRow key={run.id}>
                    <TableCell>{run.kind}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          run.state === 'failed'
                            ? 'destructive'
                            : run.state === 'succeeded'
                              ? 'secondary'
                              : 'outline'
                        }
                      >
                        {t(`runs.states.${run.state}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className='whitespace-nowrap'>
                      {formatTime(run.startedAt, i18n.language)}
                    </TableCell>
                    <TableCell className='max-w-80 text-sm break-words text-muted-foreground'>
                      {run.error ??
                        (run.counts
                          ? Object.entries(run.counts)
                              .map(([key, value]) => `${key}: ${value}`)
                              .join(', ')
                          : '—')}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({
  connection,
  onClose,
  onDeleted,
}: {
  readonly connection: ConnectionView;
  readonly onClose: () => void;
  readonly onDeleted: () => void;
}): ReactElement {
  const { t } = useTranslation(CONNECTIONS_NS);
  const api = useApiClient();
  const toaster = useToaster();
  const [busy, setBusy] = useState(false);
  async function remove(): Promise<void> {
    setBusy(true);
    try {
      await api.request({
        path: `connections/${encodeURIComponent(connection.id)}`,
        method: 'DELETE',
      });
      toaster.show({ type: 'success', title: t('delete.done') });
      onDeleted();
    } catch {
      toaster.show({ type: 'error', title: t('delete.failed') });
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t('delete.title', { name: connection.name })}
          </DialogTitle>
          <DialogDescription>{t('delete.description')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant='outline' onClick={onClose} disabled={busy}>
            {t('actions.cancel')}
          </Button>
          <Button
            variant='destructive'
            disabled={busy}
            onClick={() => void remove()}
          >
            {t('actions.delete')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
