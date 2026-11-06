import { ApiClientError, useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontalIcon } from 'lucide-react';
import { type ReactElement, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';

import { DataTable } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Badge } from '#components/ui/badge';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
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
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import { useListData } from '#hooks/use-list-data';

import { reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { TableSkeleton } from '../skeletons.js';
import type { FeishuApp, FeishuGroup, FeishuOutletContext } from './types.js';

const FORM_ID = 'feishu-app-form';

/** Route `/settings/feishu`: the app this deployment connects, and which group is which company. */
export default function FeishuPage(): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'settings', id: 'support.feishu' },
    action: 'update',
  });
  const app = useListData<{ data: FeishuApp }>('supportFeishu');
  const groups = useListData<{ data: FeishuGroup[] }>('supportFeishu/groups');
  const context: FeishuOutletContext = {
    reload: groups.reload,
    groups: groups.data?.data,
  };
  return (
    <>
      <PageContainer>
        <PageHeader
          title={t('feishu.title')}
          description={t('feishu.description')}
        />
        {app.error ? (
          <LoadError error={app.error} onRetry={app.reload} />
        ) : app.data ? (
          <AppForm
            key={app.data.data.appId ?? 'new'}
            app={app.data.data}
            editable={can.can}
            onSaved={app.reload}
          />
        ) : (
          <TableSkeleton />
        )}
        <GroupsSection request={groups} editable={can.can} />
      </PageContainer>
      <Outlet context={context} />
    </>
  );
}

function AppForm({
  app,
  editable,
  onSaved,
}: {
  readonly app: FeishuApp;
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [appId, setAppId] = useState(app.appId ?? '');
  const [appSecret, setAppSecret] = useState('');
  const [domain, setDomain] = useState(app.domain);
  const [enabled, setEnabled] = useState(app.configured ? app.enabled : true);
  const [errors, setErrors] = useState<{
    appId?: string;
    appSecret?: string;
    root?: string;
  }>({});
  const [busy, setBusy] = useState(false);

  // The connection comes up shortly after saving.
  useEffect(() => {
    if (app.connection.state !== 'connecting') return;
    const timer = window.setTimeout(onSaved, 2000);
    return () => window.clearTimeout(timer);
  }, [app.connection.state, onSaved]);

  async function save(): Promise<void> {
    const next = {
      appId: appId.trim() ? undefined : t('feishu.appIdRequired'),
      appSecret:
        appSecret || app.configured ? undefined : t('feishu.appSecretRequired'),
    };
    if (next.appId || next.appSecret) {
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.request({
        path: 'supportFeishu',
        method: 'PUT',
        json: {
          appId: appId.trim(),
          ...(appSecret ? { appSecret } : {}),
          domain,
          enabled,
        },
      });
      setAppSecret('');
      toaster.show({ type: 'success', title: t('feishu.saved') });
      onSaved();
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      setErrors({
        root:
          reason === 'FEISHU_CREDENTIALS_REFUSED'
            ? t('feishu.refused', { code: codeOf(failure) })
            : reason === 'FEISHU_UNREACHABLE'
              ? t('feishu.unreachable')
              : reason === 'FEISHU_SECRETS_NOT_CONFIGURED'
                ? t('feishu.secretsNotConfigured')
                : statusOf(failure) === 403
                  ? t('support.saveError.forbidden')
                  : t('supportEdit.saveFailed'),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className='mb-8 flex flex-col gap-3'>
      <div className='flex flex-wrap items-center gap-2'>
        <h2 className='text-base font-medium'>{t('feishu.connection')}</h2>
        <Badge
          variant={app.connection.state === 'error' ? 'destructive' : 'outline'}
        >
          {t(`feishu.state.${app.connection.state}`)}
        </Badge>
        {app.botName ? (
          <span className='text-sm text-muted-foreground'>
            {t('feishu.bot', { name: app.botName })}
          </span>
        ) : null}
      </div>
      <form
        id={FORM_ID}
        noValidate
        className='max-w-xl'
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <FieldGroup>
          <FieldDescription>{t('feishu.connectionHint')}</FieldDescription>
          <Field data-invalid={Boolean(errors.appId)}>
            <FieldLabel htmlFor={`${FORM_ID}-id`}>
              {t('feishu.appId')}
              <RequiredMark />
            </FieldLabel>
            <Input
              id={`${FORM_ID}-id`}
              autoComplete='off'
              disabled={!editable}
              value={appId}
              aria-invalid={errors.appId ? true : undefined}
              onChange={(event) => setAppId(event.target.value)}
            />
            <FieldError
              errors={[errors.appId ? { message: errors.appId } : undefined]}
            />
          </Field>
          <Field data-invalid={Boolean(errors.appSecret)}>
            <FieldLabel htmlFor={`${FORM_ID}-secret`}>
              {t('feishu.appSecret')}
              {app.configured ? null : <RequiredMark />}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-secret`}
              type='password'
              autoComplete='new-password'
              disabled={!editable}
              value={appSecret}
              placeholder={
                app.configured ? t('feishu.appSecretSaved') : undefined
              }
              aria-invalid={errors.appSecret ? true : undefined}
              onChange={(event) => setAppSecret(event.target.value)}
            />
            <FieldError
              errors={[
                errors.appSecret ? { message: errors.appSecret } : undefined,
              ]}
            />
          </Field>
          <Field>
            <FieldLabel>{t('feishu.domain')}</FieldLabel>
            <Select
              value={domain}
              disabled={!editable}
              items={{
                feishu: t('feishu.domains.feishu'),
                lark: t('feishu.domains.lark'),
              }}
              onValueChange={(value) => {
                if (value === 'feishu' || value === 'lark') setDomain(value);
              }}
            >
              <SelectTrigger aria-label={t('feishu.domain')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='feishu'>
                  {t('feishu.domains.feishu')}
                </SelectItem>
                <SelectItem value='lark'>{t('feishu.domains.lark')}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field orientation='horizontal'>
            <Switch
              id={`${FORM_ID}-enabled`}
              disabled={!editable}
              checked={enabled}
              onCheckedChange={setEnabled}
            />
            <FieldLabel htmlFor={`${FORM_ID}-enabled`}>
              {t('feishu.enabled')}
            </FieldLabel>
          </Field>
          {errors.root ? (
            <FieldError errors={[{ message: errors.root }]} />
          ) : null}
          {app.connection.error ? (
            <FieldError errors={[{ message: app.connection.error }]} />
          ) : null}
          {editable ? (
            <div>
              <Button type='submit' disabled={busy}>
                {busy ? <Spinner data-icon='inline-start' /> : null}
                {t('feishu.save')}
              </Button>
            </div>
          ) : null}
        </FieldGroup>
      </form>
    </section>
  );
}

/** Feishu's own code for a refusal, as the server passes it on. */
function codeOf(failure: unknown): string {
  if (!(failure instanceof ApiClientError)) return '—';
  const payload = failure.payload as
    | { readonly error?: { readonly metadata?: { readonly code?: unknown } } }
    | undefined;
  const code = payload?.error?.metadata?.code;
  return typeof code === 'string' ? code : '—';
}

function GroupsSection({
  request,
  editable,
}: {
  readonly request: ReturnType<typeof useListData<{ data: FeishuGroup[] }>>;
  readonly editable: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const location = useLocation();
  const navigate = useNavigate();
  const [unbinding, setUnbinding] = useState<FeishuGroup | null>(null);
  const [busy, setBusy] = useState(false);
  const nameOf = (group: FeishuGroup) => group.name ?? t('feishu.unnamed');

  async function unbind(group: FeishuGroup): Promise<void> {
    setBusy(true);
    try {
      await api.request({
        path: `supportFeishu/groups/${encodeURIComponent(group.id)}/binding`,
        method: 'DELETE',
      });
      setUnbinding(null);
    } catch {
      toaster.show({ type: 'error', title: t('supportEdit.saveFailed') });
    } finally {
      setBusy(false);
      request.reload();
    }
  }

  async function retry(group: FeishuGroup): Promise<void> {
    try {
      await api.request({
        path: `supportFeishu/groups/${encodeURIComponent(group.id)}/retry`,
        method: 'POST',
      });
      toaster.show({ type: 'success', title: t('feishu.retried') });
    } catch {
      toaster.show({ type: 'error', title: t('supportEdit.saveFailed') });
    } finally {
      request.reload();
    }
  }

  const columns: ColumnDef<FeishuGroup>[] = [
    {
      id: 'name',
      header: t('feishu.fields.name'),
      cell: ({ row }) => (
        <span className='font-medium'>{nameOf(row.original)}</span>
      ),
    },
    {
      id: 'kind',
      header: t('feishu.fields.kind'),
      cell: ({ row }) =>
        t(row.original.external ? 'feishu.external' : 'feishu.internal'),
    },
    {
      id: 'company',
      header: t('feishu.fields.company'),
      cell: ({ row }) =>
        row.original.company ? (
          row.original.company.name
        ) : (
          <Badge variant='outline'>{t('feishu.unbound')}</Badge>
        ),
    },
    {
      id: 'contact',
      header: t('feishu.fields.contact'),
      cell: ({ row }) => row.original.contact?.name ?? '—',
    },
    {
      id: 'messages',
      header: t('feishu.fields.messages'),
      cell: ({ row }) => (
        <span className='flex flex-col'>
          {row.original.waiting ? (
            <span>{t('feishu.waiting', { count: row.original.waiting })}</span>
          ) : null}
          {row.original.failed ? (
            <span className='text-destructive'>
              {t('feishu.failed', { count: row.original.failed })}
            </span>
          ) : null}
          {!row.original.waiting && !row.original.failed ? '—' : null}
        </span>
      ),
    },
    ...(editable
      ? [
          {
            id: 'actions',
            header: () => (
              <span className='sr-only'>{t('feishu.fields.actions')}</span>
            ),
            cell: ({ row }) => (
              <div className='flex justify-end'>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant='ghost'
                        size='icon'
                        aria-label={nameOf(row.original)}
                      />
                    }
                  >
                    <MoreHorizontalIcon />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align='end'>
                    <DropdownMenuGroup>
                      <DropdownMenuItem
                        onClick={() =>
                          void navigate({
                            pathname: `groups/${row.original.id}/binding`,
                            search: location.search,
                          })
                        }
                      >
                        {t(
                          row.original.company
                            ? 'feishu.rebind'
                            : 'feishu.bind',
                        )}
                      </DropdownMenuItem>
                      {row.original.failed ? (
                        <DropdownMenuItem
                          onClick={() => void retry(row.original)}
                        >
                          {t('feishu.retry')}
                        </DropdownMenuItem>
                      ) : null}
                      {row.original.company ? (
                        <DropdownMenuItem
                          variant='destructive'
                          onClick={() => setUnbinding(row.original)}
                        >
                          {t('feishu.unbind')}
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ),
          } satisfies ColumnDef<FeishuGroup>,
        ]
      : []),
  ];

  return (
    <section className='flex flex-col gap-3'>
      <div>
        <h2 className='text-base font-medium'>{t('feishu.groups')}</h2>
        <p className='text-sm text-muted-foreground'>
          {t('feishu.groupsHint')}
        </p>
      </div>
      {request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : request.loading ? (
        <TableSkeleton />
      ) : (
        <DataTable
          columns={columns}
          data={request.data?.data ?? []}
          pagination={false}
          emptyMessage={t('feishu.noGroups')}
        />
      )}
      <AlertDialog
        open={unbinding !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setUnbinding(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {unbinding
                ? t('feishu.unbindTitle', { name: nameOf(unbinding) })
                : null}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('feishu.unbindDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t('actions.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              variant='destructive'
              onClick={(event) => {
                event.preventDefault();
                if (unbinding) void unbind(unbinding);
              }}
            >
              {t('feishu.unbind')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
