import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { MoreHorizontalIcon, Trash2Icon } from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  Link,
  matchPath,
  Navigate,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
  useResolvedPath,
} from 'react-router';

import { BackButton } from '#components/back-button';
import { Loading } from '#components/loading';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RouteChildPage } from '#components/route-child-page';
import { RouteDrawer } from '#components/route-drawer';
import { Button, buttonVariants } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Skeleton } from '#components/ui/skeleton';
import { cn } from 'cn';

import { DeleteDialog } from '../delete-dialog.js';
import { InitialAvatar } from '../initial-avatar.js';
import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { DetailSkeleton } from '../skeletons.js';
import type {
  Contact,
  ContactDetail,
  ContactsOutletContext,
  ListBody,
  RecordTabsContext,
} from '../types.js';
import { ContactCard } from './contact-card.js';

type TabPath = 'tickets' | 'tasks';

/** Route `/contacts/:contactId`: the contact's page, covering the contacts list, as a company's page covers its list. */
export default function ContactPage(): ReactElement {
  const { contactId = '' } = useParams();
  // Keyed by id: going back or forward to another contact starts the page over.
  return (
    <ContactPageContent
      key={contactId}
      contactId={contactId}
      presentation='page'
    />
  );
}

/**
 * The same contact page in a drawer, over a company's Contacts tab: a record's drawer shows exactly what its page
 * shows, so it has the page's tabs, their overlays (`contactTabRoutes` in client/routes.ts) and the contact card, with
 * the name and its line as the drawer's title and Delete in its footer.
 */
export function ContactDrawerPage(): ReactElement {
  const { contactId = '' } = useParams();
  return (
    <ContactPageContent
      key={contactId}
      contactId={contactId}
      presentation='drawer'
    />
  );
}

// The side column and the two columns, as on the company page (companies/detail/index.tsx): a white column against
// the page's right edge, or parted from the tabs by a rule running to a drawer's footer.
const ASIDE = {
  page: 'lg:-my-8 lg:-mr-8 lg:min-h-[calc(100svh-4rem)] lg:border-l lg:bg-card lg:p-6',
  drawer: 'lg:-mb-5 lg:self-stretch lg:border-l lg:pb-5 lg:pl-6',
} as const;
const COLUMNS = {
  page: 'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]',
  drawer:
    'grid items-start gap-6 lg:min-h-full lg:grid-cols-[minmax(0,1fr)_19rem]',
} as const;

/** How many of a list there are: its first page of one, for a tab's count; null while unknown or not allowed. */
function useListTotal(path: string | null, revision: number): number | null {
  const api = useApiClient();
  const [result, setResult] = useState<{
    readonly key: string;
    readonly total: number | null;
  }>();
  const key = `${path ?? ''}:${revision}`;
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api.request<ListBody<unknown>>({ path, signal: controller.signal }).then(
      ({ meta }) => {
        if (!controller.signal.aborted)
          setResult({ key, total: meta.total ?? null });
      },
      () => {
        if (!controller.signal.aborted) setResult({ key, total: null });
      },
    );
    return () => controller.abort();
  }, [api, path, key]);
  return result?.key === key ? result.total : null;
}

function ContactPageContent({
  contactId,
  presentation,
}: {
  readonly contactId: string;
  readonly presentation: 'page' | 'drawer';
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const location = useLocation();
  const navigate = useNavigate();
  const pagePath = useResolvedPath('.');
  const { reload: reloadView, afterDelete } =
    useOutletContext<ContactsOutletContext>();

  // Each tab shows only to who may view its records.
  const ticketsView = useCan({
    resource: { type: 'composite', id: 'support.tickets' },
    action: 'view',
  });
  const tasksView = useCan({
    resource: { type: 'composite', id: 'support.tasks' },
    action: 'view',
  });
  const companiesView = useCan({
    resource: { type: 'composite', id: 'support.companies' },
    action: 'view',
  });
  const deletePermission = useCan({
    resource: { type: 'composite', id: 'support.contacts' },
    action: 'delete',
  });
  const tabsPending = ticketsView.isPending || tasksView.isPending;

  const [reloadCount, setReloadCount] = useState(0);
  const requestKey = `${contactId}:${reloadCount}`;
  const [result, setResult] = useState<{
    readonly key: string;
    readonly contact?: ContactDetail;
    readonly error?: unknown;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    const key = `${contactId}:${reloadCount}`;
    api
      .request<{ data: ContactDetail }>({
        path: `contacts/${encodeURIComponent(contactId)}`,
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          if (!controller.signal.aborted) setResult({ key, contact: data });
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          setResult((old) => ({ key, contact: old?.contact, error }));
          // Gone: the list behind may still show it (guideline R3, design D14).
          if (statusOf(error) === 404) reloadView();
        },
      );
    return () => controller.abort();
  }, [api, contactId, reloadCount, reloadView]);

  const loading = result?.key !== requestKey;
  const error = loading ? undefined : result?.error;
  // An inline save answers the contact without its abilities; merged over the detail held.
  const [saved, setSaved] = useState<Contact>();
  const [gone, setGone] = useState(false);
  const notFound = gone || statusOf(error) === 404;
  const loaded = result?.contact;
  const contact = useMemo<ContactDetail | undefined>(
    () =>
      loaded
        ? saved && saved.version >= loaded.version
          ? { ...loaded, ...saved }
          : loaded
        : undefined,
    [loaded, saved],
  );

  const reloadContact = useCallback(() => {
    setReloadCount((count) => count + 1);
    reloadView();
  }, [reloadView]);
  const onSaved = useCallback(
    (record: Contact) => {
      setSaved(record);
      reloadView();
    },
    [reloadView],
  );
  const onNotFound = useCallback(() => {
    setGone(true);
    reloadView();
  }, [reloadView]);

  const encoded = encodeURIComponent(contactId);
  const ticketCount = useListTotal(
    ticketsView.can ? `tickets?contactId=${encoded}&page=1&pageSize=1` : null,
    reloadCount,
  );
  const taskCount = useListTotal(
    tasksView.can
      ? `tasks?view=all&status=all&contactId=${encoded}&page=1&pageSize=1`
      : null,
    reloadCount,
  );
  const tabs: { readonly path: TabPath; readonly label: string }[] = [
    // First, so the page opens on the contact's tickets.
    ...(ticketsView.can
      ? [{ path: 'tickets' as const, label: t('contacts.tabs.tickets') }]
      : []),
    // Tasks linked to the contact's tickets.
    ...(tasksView.can
      ? [{ path: 'tasks' as const, label: t('contacts.tabs.tasks') }]
      : []),
  ];
  const counts: Record<TabPath, number | null> = {
    tickets: ticketCount,
    tasks: taskCount,
  };
  const isParentEntry =
    matchPath({ path: pagePath.pathname, end: true }, location.pathname) !==
    null;
  const currentTab = (['tickets', 'tasks'] as const).find(
    (tab) =>
      matchPath(
        { path: `${pagePath.pathname}/${tab}`, end: false },
        location.pathname,
      ) !== null,
  );

  // Held in state rather than a ref: the tabs receive focusTitle through the outlet context during render.
  const [titleElement, setTitleElement] = useState<HTMLSpanElement | null>(
    null,
  );
  const focusTitle = useCallback(() => {
    requestAnimationFrame(() => titleElement?.focus());
  }, [titleElement]);
  const outletContext = useMemo<RecordTabsContext | undefined>(
    () =>
      contact === undefined
        ? undefined
        : {
            company: contact.company ?? { id: contact.companyId, name: '' },
            contact: { id: contact.id, name: contact.name },
            reloadCompany: reloadContact,
            focusTitle,
          },
    [contact, reloadContact, focusTitle],
  );

  const [deleteOpen, setDeleteOpen] = useState(false);

  if (isParentEntry) {
    // The page's own URL goes to the first tab the viewer may see, once the checks have answered.
    if (tabsPending)
      return presentation === 'drawer' ? (
        <RouteDrawer
          title={t('contacts.detail.title')}
          className='sm:max-w-5xl'
        >
          <Loading className='min-h-64' label={t('status.loadingPage')} />
        </RouteDrawer>
      ) : (
        <RouteChildPage>
          <Loading
            // The same fixed height as the shell's page loading (client/routing/client-route.tsx).
            className='min-h-[calc(100svh-4rem)]'
            label={t('status.loadingPage')}
          />
        </RouteChildPage>
      );
    if (tabs[0])
      return (
        <Navigate
          replace
          to={{ pathname: tabs[0].path, search: location.search }}
        />
      );
  }

  const shown = notFound ? undefined : contact;
  const canDelete = Boolean(shown?.can.delete && deletePermission.can);

  // Where the company's name leads, for who may view companies: on the page, the company in a drawer over the tab on
  // screen; in a drawer, which opens over the company's own page, back to that page.
  const companyTo =
    shown?.company && companiesView.can
      ? presentation === 'page' && currentTab
        ? `${currentTab}/companies/${encodeURIComponent(shown.company.id)}`
        : `/companies/${encodeURIComponent(shown.company.id)}`
      : undefined;

  // The company and the job title, under the name.
  const description: ReactNode = shown ? (
    <>
      {shown.company ? (
        companyTo ? (
          <Link
            to={companyTo}
            className='underline-offset-4 hover:text-foreground hover:underline'
          >
            {shown.company.name}
          </Link>
        ) : (
          shown.company.name
        )
      ) : null}
      {shown.company && shown.jobTitle ? ' · ' : null}
      {shown.jobTitle}
    </>
  ) : undefined;

  const header = (
    <PageHeader
      // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button").
      back={<BackButton />}
      // The contact's initial in their own colour, as everywhere else they appear.
      media={
        shown ? (
          <InitialAvatar id={shown.id} name={shown.name} size='lg' />
        ) : undefined
      }
      title={
        <span ref={setTitleElement} tabIndex={-1} className='outline-none'>
          {shown?.name ?? t('contacts.detail.title')}
        </span>
      }
      description={description}
      titleActions={
        canDelete ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant='ghost'
                  size='icon-sm'
                  aria-label={t('support.actions.moreActions')}
                />
              }
            >
              <MoreHorizontalIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align='start' className='w-auto min-w-40'>
              <DropdownMenuGroup>
                <DropdownMenuItem
                  variant='destructive'
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2Icon />
                  {t('support.actions.delete')}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : undefined
      }
    />
  );

  let body: ReactElement;
  if (notFound || (error && !contact)) {
    body = (
      <LoadError
        error={error}
        notFound={notFound}
        onRetry={() => setReloadCount((count) => count + 1)}
      />
    );
  } else if (!shown) {
    body = (
      <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]'>
        <div
          role='status'
          aria-label={t('status.loading')}
          className='flex flex-col gap-3'
        >
          <Skeleton className='h-8 w-48' />
          <Skeleton className='h-40 w-full' />
        </div>
        <div className={ASIDE[presentation]}>
          <DetailSkeleton rows={8} />
        </div>
      </div>
    );
  } else {
    body = (
      // The header heads the left column, so the side card starts at the top of the page, beside the title.
      <div className={COLUMNS[presentation]}>
        <div className='flex min-w-0 flex-col gap-4'>
          {/* In a drawer the name and its line are the drawer's title. */}
          {presentation === 'page' ? header : null}
          {tabsPending ? (
            <Skeleton className='h-8 w-48' />
          ) : tabs.length === 0 ? (
            <p className='rounded-lg border border-dashed p-6 text-sm text-muted-foreground'>
              {t('contacts.tabsDenied')}
            </p>
          ) : (
            <div className='border-b pb-2'>
              <nav
                aria-label={t('contacts.tabs.label')}
                className='flex flex-wrap gap-1'
              >
                {tabs.map((tab) => (
                  <NavLink
                    key={tab.path}
                    className={cn(
                      buttonVariants({ variant: 'ghost', size: 'sm' }),
                      'text-muted-foreground aria-[current=page]:bg-tint aria-[current=page]:text-foreground',
                    )}
                    to={{ pathname: tab.path, search: location.search }}
                  >
                    {tab.label}
                    {typeof counts[tab.path] === 'number' ? (
                      <span className='text-xs text-muted-foreground tabular-nums'>
                        {counts[tab.path]}
                      </span>
                    ) : null}
                  </NavLink>
                ))}
              </nav>
            </div>
          )}
          {/* The tab on screen and the overlays it opens. */}
          {outletContext ? <Outlet context={outletContext} /> : null}
        </div>
        <aside className={ASIDE[presentation]}>
          <ContactCard
            contact={shown}
            companyTo={companyTo}
            onSaved={onSaved}
            onNotFound={onNotFound}
          />
        </aside>
      </div>
    );
  }

  const deleteDialog = (
    <DeleteDialog
      open={deleteOpen}
      onOpenChange={setDeleteOpen}
      target={
        contact
          ? {
              name: contact.name,
              path: `contacts/${encodeURIComponent(contact.id)}`,
            }
          : null
      }
      title={(name) => t('contacts.delete.title', { name })}
      description={t('contacts.delete.description')}
      success={(name) => t('contacts.delete.success', { name })}
      onDeleted={() => {
        setDeleteOpen(false);
        // Back to the view behind, which refreshes and arranges its focus (design §6).
        afterDelete();
        void navigate(
          { pathname: '..', search: location.search },
          { relative: 'route', replace: true },
        );
      }}
      onUncertain={reloadContact}
    />
  );

  if (presentation === 'drawer')
    return (
      <RouteDrawer
        className='sm:max-w-5xl'
        // The contact's own page, on the tab shown here.
        pageTo={`/contacts/${encoded}${currentTab ? `/${currentTab}` : ''}`}
        title={shown?.name ?? t('contacts.detail.title')}
        description={description}
        footer={
          canDelete ? (
            <Button variant='destructive' onClick={() => setDeleteOpen(true)}>
              {t('support.actions.delete')}
            </Button>
          ) : undefined
        }
      >
        {body}
        {deleteDialog}
      </RouteDrawer>
    );

  return (
    <RouteChildPage>
      <PageContainer>
        {/* While the contact loads or fails, the header stands alone above it. */}
        {shown ? null : header}
        {body}
      </PageContainer>
      {deleteDialog}
    </RouteChildPage>
  );
}
