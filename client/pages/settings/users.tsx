import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';
import { useUrlSearch } from '#hooks/use-url-search';
import { RecordLink } from '#components/record-link';
import { BackButton } from '#components/back-button';
import { safeReturnTo } from '../../lib/return-to.js';
import {
  readTableUrlState,
  useTableUrlState,
} from '#hooks/use-table-url-state';
import { DataTable, DataTableColumnHeader } from '#components/data-table';
import type { ColumnDef } from '@tanstack/react-table';
import { useSettingsData, useUserPermission } from './hooks.js';
import { ResetPasswordDialog } from './reset-password-dialog.js';
import {
  ApiClientError,
  resolveListState,
  useApiClient,
  useSubmission,
  useToaster,
} from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  UsersClient,
  type ManagedUser,
  type UsersOptions,
} from '@nocobase/app-plugin-users/client/user-client';
import {
  useCallback,
  useRef,
  useMemo,
  useState,
  useEffect,
  type ReactElement,
} from 'react';
import { Link, Outlet, useLocation, useResolvedPath } from 'react-router';
import { PlusIcon } from 'lucide-react';
import {
  AppliedFiltersBar,
  type FilterDimension,
  FilterMenu,
} from '#components/filter-menu';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button, buttonVariants } from '#components/ui/button';
import { cn } from 'cn';
import { StatusBadge } from '#components/status-badge';
import { RowActions } from '#components/row-actions';
import { ConfirmAction, SettingsError } from './shared.js';
import { Hint } from '#components/hint';

// The two kinds of account the page lists apart, and the role scope that tells them apart (server/providers/support.ts).
const USER_VIEWS = ['staff', 'customers'] as const;
type UserView = (typeof USER_VIEWS)[number];
const CUSTOMER_PORTAL_SCOPE = 'customerPortal';

// Columns shrunk to their content, and the one that takes what is left (see DataTable's `meta.className`). The one that
// takes what is left keeps a width of its own: `max-w-0` alone let a phone squeeze it to nothing, its title running into
// the next column's; with a minimum the table scrolls sideways instead and the value shows cut off with an ellipsis.
const FIT = { className: 'w-px whitespace-nowrap' };
const FILL = { className: 'w-full max-w-0 min-w-40' };

/** What the customer tab reads of a customer account's contact (GET /contacts?userIds=…). */
interface CustomerContact {
  readonly id: string;
  readonly company: { readonly id: string; readonly name: string } | null;
  readonly portal: { readonly userId: string | null };
}

/** The list's URL on another tab: the first page, without the role filter, which only the staff tab has. */
function viewSearch(params: URLSearchParams, view: UserView): string {
  const next = new URLSearchParams(params);
  for (const key of ['page', 'roleScope', 'role']) next.delete(key);
  if (view === 'customers') next.set('view', 'customers');
  else next.delete('view');
  const text = next.toString();
  return text ? `?${text}` : '';
}

// The account states the status filter offers, as the URL and the server take them.
const STATUSES = ['enabled', 'disabled'] as const;

function UserName({ user }: { readonly user: ManagedUser }): ReactElement {
  const canUpdate = useUserPermission('update', user.id);
  const canAssign = useUserPermission('assign-role', user.id);
  const location = useLocation();
  return canUpdate || canAssign ? (
    <RecordLink to={{ pathname: `${user.id}/edit`, search: location.search }}>
      {user.name}
    </RecordLink>
  ) : (
    <span className='font-medium'>{user.name}</span>
  );
}

function UserActions({
  user,
  reload,
}: {
  readonly user: ManagedUser;
  readonly reload: (updated?: ManagedUser) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const client = useMemo(() => new UsersClient(api), [api]);
  const canDisable = useUserPermission('disable', user.id);
  const canEnable = useUserPermission('enable', user.id);
  const canRevoke = useUserPermission('revoke-sessions', user.id);
  const canResetPassword = useUserPermission('reset-password', user.id);
  const [resetting, setResetting] = useState(false);
  const [action, setAction] = useState<
    'disable' | 'enable' | 'revokeSessions'
  >();
  const [requestBusy, setRequestBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const submission = useSubmission();
  const busy = requestBusy || submission.submitting;
  const run = async () => {
    if (!action) return;
    setRequestBusy(true);
    setError(undefined);
    try {
      const outcome = await submission.run(
        { action, id: user.id },
        async (key) => ({ updated: await client[action](user.id, key) }),
      );
      if (!outcome) return;
      const updated = outcome.updated;
      toaster.show({
        type: 'success',
        title: t(`settings.userActionSaved.${action}`, { name: user.name }),
      });
      setAction(undefined);
      reload(updated ?? undefined);
    } catch (next) {
      setError(next);
    } finally {
      setRequestBusy(false);
    }
  };
  return (
    <>
      <RowActions
        label={t('settings.actionsFor', { name: user.name })}
        actions={[
          !user.disabledAt &&
            canDisable && {
              key: 'disable',
              label: t('settings.disable'),
              onClick: () => setAction('disable'),
            },
          Boolean(user.disabledAt) &&
            canEnable && {
              key: 'enable',
              label: t('settings.enable'),
              onClick: () => setAction('enable'),
            },
          canRevoke && {
            key: 'revokeSessions',
            label: t('settings.revokeSessions'),
            onClick: () => setAction('revokeSessions'),
          },
          // Application change: the Users plugin resets a password, the prepared page offered no way to.
          canResetPassword && {
            key: 'resetPassword',
            label: t('settings.resetPassword.action'),
            onClick: () => setResetting(true),
          },
        ]}
      />
      <ResetPasswordDialog
        user={user}
        client={client}
        open={resetting}
        onClose={() => setResetting(false)}
      />
      <ConfirmAction
        open={Boolean(action)}
        title={t(
          `settings.${action === 'disable' ? 'disableTitle' : action === 'enable' ? 'enableTitle' : 'revokeTitle'}`,
          { name: user.name },
        )}
        description={
          <>
            <p>
              {t(
                action === 'disable'
                  ? 'settings.disableHint'
                  : action === 'enable'
                    ? 'settings.enableHint'
                    : 'settings.revokeHint',
              )}
            </p>
            <SettingsError error={error} />
          </>
        }
        confirmLabel={t(`settings.${action ?? 'confirm'}`)}
        busy={busy}
        onCancel={() => setAction(undefined)}
        onConfirm={() => void run()}
      />
    </>
  );
}

export default function UsersPage(): ReactElement {
  const { t } = useTranslation();
  const { params, setParams, active } = useListLocation();
  const location = useLocation();
  const listPath = useResolvedPath('.').pathname;
  // Application change: the list filters through the header's Filters menu, its keyword typed in the menu's search box.
  // Focus that would have returned to a search box (back from a drawer, after an update) lands on the Filters button.
  const filtersRef = useRef<HTMLDivElement>(null);
  const focusFilters = useCallback(
    () => filtersRef.current?.querySelector<HTMLElement>('button')?.focus(),
    [],
  );
  const previousPathRef = useRef(location.pathname);
  useEffect(() => {
    const returned =
      previousPathRef.current !== location.pathname &&
      location.pathname === listPath;
    previousPathRef.current = location.pathname;
    if (!returned) return;
    const frame = requestAnimationFrame(() => {
      if (
        document.activeElement === document.body ||
        !document.activeElement?.isConnected
      )
        focusFilters();
    });
    return () => cancelAnimationFrame(frame);
  }, [focusFilters, listPath, location.pathname]);
  const options = useSettingsData<{ data: UsersOptions }>('users/options');
  const roleScopes = useMemo(
    () => options.data?.data.roleScopes ?? [],
    [options.data],
  );
  const returnTo = safeReturnTo(params.get('returnTo'));
  // The keyword the list was asked with, read with the other filters (kept while a drawer covers the list); the menu's
  // box writes it.
  const keyword = params.get('q')?.trim() ?? '';
  const { inputProps: keywordInput, clear: clearKeyword } = useUrlSearch({
    resetParams: ['page'],
  });
  const roleScope = params.get('roleScope') ?? '';
  const role = params.get('role') ?? '';
  // Application change: staff and customer portal accounts are listed apart, on two tabs. The customer-portal role
  // scope (server/providers/support.ts) finds either kind; a role filter, on the staff tab, already leaves customers
  // out, as they hold no roles.
  const view: UserView =
    params.get('view') === 'customers' ? 'customers' : 'staff';
  const roleText = useCallback(
    (option: { label: string; labelI18nKey?: string; labelI18nNs?: string }) =>
      option.labelI18nKey
        ? t(option.labelI18nKey, {
            ns: option.labelI18nNs,
            defaultValue: option.label,
          })
        : option.label,
    [t],
  );
  const roleChoices = roleScopes
    .filter((scope) => scope.key !== CUSTOMER_PORTAL_SCOPE)
    .flatMap((scope) =>
      scope.options.map((option) => ({
        value: JSON.stringify([scope.key, option.value]),
        label: `${roleText(scope)} · ${roleText(option)}`,
      })),
    );
  const selectedRole =
    roleScope && role ? JSON.stringify([roleScope, role]) : null;
  const { paginationState, sortingState } = readTableUrlState(params, {
    defaultPageSize: 20,
    pageSizeOptions: [20, 50, 100],
    sortColumns: ['name'],
  });
  const page = paginationState.pageIndex + 1;
  const status = STATUSES.find((value) => value === params.get('status'));
  const pageSize = paginationState.pageSize;
  const updateFilter = (change: (next: URLSearchParams) => void) => {
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        change(next);
        next.delete('page');
        return next;
      },
      { replace: true },
    );
  };
  const remote = new URLSearchParams({
    ...(keyword ? { q: keyword } : {}),
    page: String(page),
    pageSize: String(pageSize),
    ...(status ? { status } : {}),
    ...(view === 'customers'
      ? { roleScope: CUSTOMER_PORTAL_SCOPE, role: 'customer' }
      : roleScope || role
        ? { ...(roleScope ? { roleScope } : {}), ...(role ? { role } : {}) }
        : { roleScope: CUSTOMER_PORTAL_SCOPE, role: 'staff' }),
    ...(sortingState[0]
      ? {
          sort: sortingState[0].id,
          order: sortingState[0].desc ? 'desc' : 'asc',
        }
      : {}),
  });
  const requestPath = `users?${remote}`;
  const request = useSettingsData<{
    data: readonly ManagedUser[];
    meta: { total: number };
  }>(requestPath, { keepPreviousData: true, active });
  const hasCurrentResponse = request.path === requestPath;
  const tableState = useTableUrlState({
    active,
    revision: request.revision,
    defaultPageSize: 20,
    pageSizeOptions: [20, 50, 100],
    sortColumns: ['name'],
    rowCount:
      hasCurrentResponse && !request.loading && !request.error
        ? request.data?.meta.total
        : undefined,
  });
  const clearFilters = () =>
    updateFilter((next) => {
      for (const key of ['q', 'status', 'roleScope', 'role']) next.delete(key);
    });
  const { data: pageData, replaceData, reload: refreshUsers } = request;
  const reload = useCallback(
    (updated?: ManagedUser) => {
      if (updated && pageData)
        replaceData({
          ...pageData,
          data: pageData.data.map((row) =>
            row.id === updated.id ? updated : row,
          ),
        });
      refreshUsers();
      if (updated && location.pathname === listPath)
        requestAnimationFrame(focusFilters);
    },
    [
      pageData,
      replaceData,
      refreshUsers,
      location.pathname,
      listPath,
      focusFilters,
    ],
  );
  const canCreate = useUserPermission('create');
  const canAssign = useUserPermission('assign-role');
  const rows = request.data?.data ?? [];
  const filtered = Boolean(keyword || status || roleScope || role);
  const listState = resolveListState(
    {
      data: hasCurrentResponse ? request.data : undefined,
      error: tableState.error ?? request.error,
      isPending: request.loading && !hasCurrentResponse,
    },
    hasCurrentResponse ? (request.data?.meta.total ?? rows.length) : 0,
    filtered,
  );
  const canShowCreate =
    canCreate &&
    canAssign &&
    (listState === 'empty' ||
      listState === 'ready' ||
      listState === 'no-results' ||
      listState === 'refresh-failed');
  // On the customer tab, each account's contact and company, read for the accounts on the page (who may not view
  // contacts sees the column empty).
  const accountIds = view === 'customers' ? rows.map((row) => row.id) : [];
  const accounts = useListData<{ data: readonly CustomerContact[] }>(
    `contacts?${new URLSearchParams({ userIds: accountIds.join(','), pageSize: '100' })}`,
    { active: accountIds.length > 0, keepPreviousData: true },
  );
  const statusOfAccounts: unknown =
    accounts.error instanceof ApiClientError
      ? accounts.error.status
      : undefined;
  const contactOf = useMemo(
    () =>
      new Map(
        (accounts.data?.data ?? []).flatMap((contact) =>
          contact.portal.userId ? [[contact.portal.userId, contact]] : [],
        ),
      ),
    [accounts.data],
  );
  const columns = useMemo<ColumnDef<ManagedUser>[]>(
    () => [
      {
        accessorKey: 'name',
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t('settings.name')} />
        ),
        enableHiding: false,
        meta: FIT,
        cell: ({ row }) => <UserName user={row.original} />,
      },
      {
        accessorKey: 'email',
        header: t('settings.email'),
        enableSorting: false,
        // The column that takes the spare width; a longer address is cut off, whole in a hint on hover, focus or a tap.
        meta: FILL,
        cell: ({ row }) => (
          <Hint
            text={row.original.email}
            render={<span className='block truncate' />}
          >
            {row.original.email}
          </Hint>
        ),
      },
      {
        id: 'status',
        header: t('settings.status'),
        enableSorting: false,
        meta: FIT,
        cell: ({ row }) => (
          <StatusBadge tone={row.original.disabledAt ? 'neutral' : 'success'}>
            {t(
              row.original.disabledAt
                ? 'settings.disabled'
                : 'settings.enabled',
            )}
          </StatusBadge>
        ),
      },
      view === 'customers'
        ? {
            // A customer holds no roles: the company and contact the account belongs to say who it is.
            id: 'company',
            header: t('settings.customerCompany'),
            enableSorting: false,
            meta: FIT,
            cell: ({ row }) => {
              const contact = contactOf.get(row.original.id);
              return contact?.company ? (
                <RecordLink
                  to={`/companies/${encodeURIComponent(contact.company.id)}/contacts/${encodeURIComponent(contact.id)}`}
                >
                  {contact.company.name}
                </RecordLink>
              ) : (
                <span className='text-muted-foreground'>—</span>
              );
            },
          }
        : {
            id: 'roles',
            header: t('settings.assignedRoles'),
            enableSorting: false,
            meta: FIT,
            cell: ({ row }) =>
              Object.entries(row.original.roleScopes)
                .flatMap(([scopeKey, value]) => {
                  const scope = roleScopes.find(
                    (entry) => entry.key === scopeKey,
                  );
                  return (typeof value === 'string' ? [value] : value).map(
                    (key) => {
                      const option = scope?.options.find(
                        (entry) => entry.value === key,
                      );
                      return option ? roleText(option) : key;
                    },
                  );
                })
                .join(', ') || t('settings.noAssignedRoles'),
          },
      {
        id: 'actions',
        header: () => <span className='sr-only'>{t('settings.actions')}</span>,
        enableSorting: false,
        meta: FIT,
        cell: ({ row }) => <UserActions user={row.original} reload={reload} />,
      },
    ],
    [t, reload, roleScopes, roleText, view, contactOf],
  );
  const create =
    canCreate && canAssign ? (
      <Button
        nativeButton={false}
        render={<Link to={{ pathname: 'create', search: location.search }} />}
      >
        <PlusIcon />
        {t('settings.newUser')}
      </Button>
    ) : null;
  // The filters, a menu in the header before the create button, as on the support lists.
  const filterDimensions: FilterDimension[] = [
    {
      key: 'status',
      label: t('settings.status'),
      options: STATUSES.map((value) => ({
        value,
        label: t(`settings.${value}`),
      })),
      value: status ?? null,
      onChange: (value) =>
        updateFilter((next) => {
          if (value) next.set('status', value);
          else next.delete('status');
        }),
    },
    ...(view === 'customers'
      ? []
      : [
          {
            key: 'role',
            label: t('settings.assignedRoles'),
            options: roleChoices,
            value: selectedRole,
            // A role the options no longer list (retired, or not loaded yet) is still named, from the URL.
            valueLabel: selectedRole ? `${roleScope} · ${role}` : undefined,
            onChange: (value) =>
              updateFilter((next) => {
                if (value) {
                  const [scope, key] = JSON.parse(value) as [string, string];
                  next.set('roleScope', scope);
                  next.set('role', key);
                } else {
                  next.delete('roleScope');
                  next.delete('role');
                }
              }),
          } satisfies FilterDimension,
        ]),
  ];
  const filterKeyword = {
    applied: keyword,
    inputProps: keywordInput,
    onClear: () => clearKeyword(),
    placeholder: t('listToolbar.searchIn.users'),
  };
  return (
    <>
      <PageContainer>
        <PageHeader
          back={
            returnTo ? (
              <BackButton to={returnTo}>
                {t('settings.backToSource')}
              </BackButton>
            ) : undefined
          }
          title={t('settings.users')}
          description={t('settings.usersDescription')}
          actions={
            <>
              <div ref={filtersRef} className='contents'>
                <FilterMenu
                  dimensions={filterDimensions}
                  keyword={filterKeyword}
                  onClear={clearFilters}
                />
              </div>
              {/* A customer's account comes from its contact, so it is not created here. */}
              {view === 'staff' && canShowCreate ? create : null}
            </>
          }
        />
        <nav
          aria-label={t('settings.userViews.label')}
          className='-mt-2 flex gap-1 border-b pb-2'
        >
          {USER_VIEWS.map((option) => (
            <Link
              key={option}
              aria-current={view === option ? 'page' : undefined}
              className={cn(
                buttonVariants({ variant: 'ghost', size: 'sm' }),
                'text-muted-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground',
              )}
              to={{ search: viewSearch(params, option) }}
              replace
            >
              {t(`settings.userViews.${option}`)}
            </Link>
          ))}
        </nav>
        {Boolean(roleScope) !== Boolean(role) && (
          <p role='alert' className='text-sm text-destructive'>
            {t('settings.roleFilterIncomplete')}
          </p>
        )}
        <SettingsError error={options.error} retry={options.reload} />
        {/* Who may not view contacts sees the column blank; any other failure must not read as "no contact". */}
        {statusOfAccounts === 403 ? null : (
          <SettingsError error={accounts.error} retry={accounts.reload} />
        )}
        {/* The filters applied, at the top of the list. */}
        <AppliedFiltersBar
          dimensions={filterDimensions}
          keyword={filterKeyword}
        />
        <DataTable<ManagedUser>
          columns={columns}
          data={rows}
          getRowId={(row) => row.id}
          manualPagination
          rowCount={request.data?.meta.total ?? 0}
          {...tableState}
          manualSorting
          showSelectedCount={false}
          loading={active && request.loading}
          loadingIdentity={requestPath}
          listState={listState}
          onRetry={request.reload}
          onClearFilters={clearFilters}
          // The count on the pager's line, not as a line of its own below it; a previous query's total is never shown as
          // the current one.
          summary={
            hasCurrentResponse
              ? t('settings.total', { count: request.data?.meta.total ?? 0 })
              : undefined
          }
        />
      </PageContainer>
      <Outlet context={{ reload }} />
    </>
  );
}
