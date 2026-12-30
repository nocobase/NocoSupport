// Ejected from @nocobase/app-plugin-users@3.0.0-beta.6: client/pages/users/users.tsx (sha256:9d90a16a9580) units: settingsUsers
import {
  InviteUsersButton,
  NewUserButton,
  RefreshButton,
  UserActions,
  UserCard,
  UserCreatedAt,
  UserInvitations,
  UserName,
  UserRoles,
  UserRoleFilter,
  UserSearch,
  UserStatus,
  UserStatusFilter,
  UsersReturnLink,
  UsersTable,
  useUserInvitations,
  useUsersList,
  type ManagedUser,
  type UserFormOutletContext,
} from '@nocobase/app-plugin-users/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { useMemo, type ReactElement } from 'react';
import { Navigate, Outlet } from 'react-router';

import { DataTableColumnHeader } from '#components/data-table';
import { Hint } from '#components/hint';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { useListLocation } from '#hooks/use-list-location';

import {
  AccountViewTabs,
  CustomerCard,
  CustomerCompany,
  CustomerContactsError,
} from '../../../../../pages/settings/account-view-parts.js';
import {
  accountViewRedirect,
  APP_NAMESPACE,
  CustomerContactsContext,
  useAccountList,
  useAccountView,
  useAssignableOptions,
  useCustomerContacts,
} from '../../../../../pages/settings/account-views.js';

/** A row of the list: what `GET /users` returns. Widen it with the fields an application's list route adds. */
type User = ManagedUser;

/**
 * User management at `/settings/users`: the users table with search, Status and Role filters, sorting by name, email
 * and creation date, a manual refresh, cards with a Sort menu on a phone, the Invite users dialog and the pending
 * invitations under the table, and the New user dialog and Edit user drawer opening over it.
 */
function UsersPageContent(): ReactElement {
  // The plugin's namespace, written out so that an application's locale checks see these keys are the plugin's.
  const { t } = useTranslation('@nocobase/app-plugin-users');
  // Application change: colleagues and customer portal accounts on two tabs (`client/pages/settings/account-views.ts`).
  const { t: tApp } = useTranslation(APP_NAMESPACE);
  const view = useAccountView();
  const list = useAccountList(useUsersList<User>(), view);
  const contacts = useCustomerContacts(view, list.rows);
  const assignable = useAssignableOptions(list.optionsRequest);
  const invitations = useUserInvitations();
  const { reload, roleNames, options } = list;
  // Application change: a customer's account is turned off on its contact, never deleted here.
  const rowOptions = useMemo(
    () =>
      view === 'customers' && options
        ? { ...options, deletionEnabled: false }
        : options,
    [view, options],
  );
  const columns = useMemo<ColumnDef<User>[]>(() => {
    const usernameColumn: ColumnDef<User> = {
      accessorKey: 'username',
      header: t('management.username'),
      enableSorting: false,
      cell: ({ row }) => (
        // Application change: the hint opens on a tap too, as a native title never does.
        <Hint
          text={row.original.username}
          render={<span className='block max-w-40 truncate' />}
        >
          {row.original.username}
        </Hint>
      ),
    };
    return [
      {
        accessorKey: 'name',
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t('management.name')} />
        ),
        enableHiding: false,
        cell: ({ row }) => <UserName user={row.original} />,
      },
      // Application change: a customer signs in by email and has no username.
      ...(view === 'customers' ? [] : [usernameColumn]),
      {
        accessorKey: 'email',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('management.email')}
          />
        ),
        cell: ({ row }) => (
          <Hint
            text={row.original.email}
            render={<span className='block max-w-64 truncate' />}
          >
            {row.original.email}
          </Hint>
        ),
      },
      {
        id: 'status',
        header: t('management.status'),
        enableSorting: false,
        cell: ({ row }) => <UserStatus user={row.original} />,
      },
      // Application change: a customer holds no roles; the company the account belongs to says who it is.
      view === 'customers'
        ? {
            id: 'company',
            header: tApp('settings.customerCompany'),
            enableSorting: false,
            cell: ({ row }) => <CustomerCompany userId={row.original.id} />,
          }
        : {
            id: 'roles',
            header: t('management.assignedRoles'),
            enableSorting: false,
            cell: ({ row }) => <UserRoles names={roleNames(row.original)} />,
          },
      {
        accessorKey: 'createdAt',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('management.createdAt')}
          />
        ),
        cell: ({ row }) => <UserCreatedAt user={row.original} />,
      },
      {
        id: 'actions',
        header: () => (
          <span className='sr-only'>{t('management.actions')}</span>
        ),
        enableSorting: false,
        cell: ({ row }) => (
          <UserActions
            user={row.original}
            reload={reload}
            options={rowOptions}
          />
        ),
      },
    ];
  }, [t, tApp, reload, roleNames, rowOptions, view]);
  const outlet: UserFormOutletContext<User> = {
    reload,
    options: assignable,
  };
  return (
    <>
      <PageContainer>
        <UsersReturnLink list={list} />
        <PageHeader
          title={t('management.users')}
          description={t('management.usersDescription')}
          actions={
            <>
              {/* Application change: a customer's account comes from its contact, so it is not created or invited here. */}
              {view === 'staff' && invitations.canInvite && list.loaded ? (
                <InviteUsersButton
                  invitations={invitations}
                  options={assignable}
                />
              ) : null}
              {view === 'staff' && list.canCreate ? <NewUserButton /> : null}
              <RefreshButton
                label={t('management.refresh')}
                refreshing={list.table.loading || invitations.loading}
                onRefresh={() => {
                  reload();
                  if (view === 'staff' && invitations.canInvite)
                    invitations.reload();
                }}
              />
            </>
          }
        />
        <AccountViewTabs view={view} />
        <CustomerContactsError contacts={contacts} />
        <CustomerContactsContext.Provider value={contacts}>
          <UsersTable
            list={list}
            columns={columns}
            search={<UserSearch list={list} />}
            filters={
              <>
                <UserStatusFilter list={list} />
                {view === 'staff' ? <UserRoleFilter list={list} /> : null}
              </>
            }
            renderCard={(row, card) =>
              view === 'customers' ? (
                <CustomerCard user={row.original} actions={card.actions} />
              ) : (
                <UserCard
                  user={row.original}
                  roles={roleNames(row.original)}
                  actions={card.actions}
                />
              )
            }
          />
        </CustomerContactsContext.Provider>
        {view === 'staff' ? (
          <UserInvitations invitations={invitations} roleNames={roleNames} />
        ) : null}
      </PageContainer>
      <Outlet context={outlet} />
    </>
  );
}

/** Application change: the list always shows one kind of account, so an address naming none opens on the staff tab. */
export default function UsersPage(): ReactElement {
  const { params, active } = useListLocation();
  // Under a form opened directly the list has no address of its own yet; it takes one once the form closes.
  const redirect = active ? accountViewRedirect(params) : undefined;
  return redirect ? (
    <Navigate to={{ search: redirect }} replace />
  ) : (
    <UsersPageContent />
  );
}
