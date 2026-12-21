import type {
  ManagedUser,
  UsersList,
  UsersOptions,
} from '@nocobase/app-plugin-users/client';
import { ApiClientError } from '@nocobase/app-client';
import { createContext, useMemo } from 'react';

import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';

// What this application adds to the Users plugin's list (`client/overrides/@nocobase/app-plugin-users/`): colleagues and
// customer portal accounts listed apart. The `customerPortal` role scope (`server/providers/support.ts`) tells them
// apart, so a tab is that scope's filter in the address, which the plugin's own list state reads.

/** The page renders in the plugin's namespace; what is worded here is the application's (its package name). */
export const APP_NAMESPACE = 'nocosupport';

const CUSTOMER_PORTAL_SCOPE = 'customerPortal';
export const ACCOUNT_VIEWS = ['staff', 'customers'] as const;
export type AccountView = (typeof ACCOUNT_VIEWS)[number];

/** The role each tab filters by; `staff` is every account but a customer's (the scope answers it, but lists no such role). */
const VIEW_ROLES: Readonly<Record<AccountView, string>> = {
  staff: 'staff',
  customers: 'customer',
};

/** The address of a tab: `params` with the tab's role filter in place of any other. */
export function withView(
  params: URLSearchParams,
  view: AccountView,
): URLSearchParams {
  const next = new URLSearchParams(params);
  next.delete('view');
  next.set('roleScope', CUSTOMER_PORTAL_SCOPE);
  next.set('role', VIEW_ROLES[view]);
  return next;
}

/**
 * The address the list is to be opened at instead: without a role filter it opens on the staff tab (`?view=customers`,
 * the address the customers' tab had before, on that tab). Undefined when the address already names what to list.
 */
export function accountViewRedirect(
  params: URLSearchParams,
): string | undefined {
  if (params.has('roleScope') || params.has('role')) return undefined;
  return `?${withView(params, params.get('view') === 'customers' ? 'customers' : 'staff')}`;
}

export function useAccountView(): AccountView {
  const { params } = useListLocation();
  return params.get('roleScope') === CUSTOMER_PORTAL_SCOPE &&
    params.get('role') === VIEW_ROLES.customers
    ? 'customers'
    : 'staff';
}

const scopeOfChoice = (value: string): string | undefined =>
  value === 'all' ? undefined : (JSON.parse(value) as [string, string])[0];

/**
 * The plugin's list with the tab taken out of its filters: a tab is not a filter the viewer applied, so it is not
 * counted, clearing the filters keeps it, and the role filter offers only roles a colleague can hold.
 */
export function useAccountList<TUser extends ManagedUser>(
  list: UsersList<TUser>,
  view: AccountView,
): UsersList<TUser> {
  const { params, setParams } = useListLocation();
  const roleChosen =
    list.role.selected !== 'all' &&
    scopeOfChoice(list.role.selected) !== CUSTOMER_PORTAL_SCOPE;
  const statusChosen = list.status !== 'all';
  const filtered = Boolean(params.get('q')) || statusChosen || roleChosen;
  return {
    ...list,
    role: {
      ...list.role,
      selected: roleChosen ? list.role.selected : 'all',
      choices: list.role.choices.filter(
        (choice) => scopeOfChoice(choice.value) !== CUSTOMER_PORTAL_SCOPE,
      ),
    },
    table: {
      ...list.table,
      filtered,
      filterCount: (statusChosen ? 1 : 0) + (roleChosen ? 1 : 0),
      listState:
        list.table.listState === 'no-results' && !filtered
          ? 'empty'
          : list.table.listState,
      clearFilters: () => {
        list.search.setValue('');
        setParams(
          (old) => {
            const next = withView(old, view);
            for (const key of ['q', 'status', 'page']) next.delete(key);
            return next;
          },
          { replace: true },
        );
      },
    },
  };
}

/** The role scopes a form may assign from: the customer portal's roles follow the contact and are never given here. */
export function useAssignableOptions(
  request: UsersList['optionsRequest'],
): UsersList['optionsRequest'] {
  return useMemo(() => {
    const data: UsersOptions | undefined = request.data;
    return data
      ? {
          ...request,
          data: {
            ...data,
            roleScopes: data.roleScopes.filter(
              (scope) => scope.key !== CUSTOMER_PORTAL_SCOPE,
            ),
          },
        }
      : request;
  }, [request]);
}

/** What the customers' tab reads of an account's contact (GET /contacts?userIds=…). */
interface CustomerContact {
  readonly id: string;
  readonly company: { readonly id: string; readonly name: string } | null;
  readonly portal: { readonly userId: string | null };
}

export interface CustomerContacts {
  readonly of: (userId: string) => CustomerContact | undefined;
  readonly error: unknown;
  readonly reload: () => void;
}

/** Each customer account's contact and company, read for the accounts on the page; nothing on the staff tab. */
export function useCustomerContacts(
  view: AccountView,
  rows: readonly ManagedUser[],
): CustomerContacts {
  const ids = view === 'customers' ? rows.map((row) => row.id) : [];
  const { data, error, reload } = useListData<{
    data: readonly CustomerContact[];
  }>(
    `contacts?${new URLSearchParams({ userIds: ids.join(','), pageSize: '100' })}`,
    { active: ids.length > 0, keepPreviousData: true },
  );
  return useMemo(() => {
    const byUser = new Map(
      (data?.data ?? []).flatMap((contact) =>
        contact.portal.userId ? [[contact.portal.userId, contact]] : [],
      ),
    );
    return {
      of: (userId) => byUser.get(userId),
      // Who may not view contacts sees the column empty; any other failure must not read as "no contact".
      error:
        error instanceof ApiClientError && error.status === 403
          ? undefined
          : error,
      reload,
    };
  }, [data, error, reload]);
}

/**
 * The contacts of the accounts listed, for the cells of the Company column. They are read after the rows: through a
 * context the column stays the same when they arrive, so the table keeps its cells (and an open row menu) mounted.
 */
export const CustomerContactsContext = createContext<
  CustomerContacts | undefined
>(undefined);
