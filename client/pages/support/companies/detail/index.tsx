import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { MoreHorizontalIcon, Trash2Icon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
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
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Skeleton } from '#components/ui/skeleton';
import { tabLinkClassName } from '#components/tab-link';

import { DeleteDialog } from '../../delete-dialog.js';
import { statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import { OpenTicketsBadge } from '../../open-tickets-badge.js';
import { DetailSkeleton } from '../../skeletons.js';
import type {
  Company,
  CompanyDetail,
  CompanyLogo as CompanyLogoValue,
  CompanyPageOutletContext,
  ListOutletContext,
} from '../../types.js';
import { useListTotal } from '../../use-list-total.js';
import { CompanyLogoControl } from '../company-logo.js';
import { CompanyCard } from './company-card.js';

type TabPath = 'contacts' | 'services' | 'tickets' | 'tasks' | 'attachments';

/** Route `/companies/:companyId`: the company's page, covering the list (design §3, T2.1). */
export default function CompanyPage(): ReactElement {
  const { companyId = '' } = useParams();
  // Keyed by id: going back or forward to another company starts the page over.
  return (
    <CompanyPageContent
      key={companyId}
      companyId={companyId}
      presentation='page'
    />
  );
}

/**
 * The same company page in a drawer, over a list that names companies (the contacts list): a record's drawer shows
 * exactly what its page shows, so it has the page's tabs, their overlays (`companyTabRoutes` in client/routes.ts) and
 * the company card, with the name and its line as the drawer's title and Delete in its footer.
 */
export function CompanyDrawerPage(): ReactElement {
  const { companyId = '' } = useParams();
  return (
    <CompanyPageContent
      key={companyId}
      companyId={companyId}
      presentation='drawer'
    />
  );
}

// The side column of the page: a white column from the top of the page to its bottom, against its right edge (the
// negative margins undo the page's padding). In a drawer the column is parted from the tabs by a rule that runs to the
// drawer's footer: the column stretches down the body and over its bottom padding.
const ASIDE = {
  // Padded as a ticket's side column is, so every side column reads alike; the rule between its cards reaches past
  // that padding (`--side-gutter`, styles.css), and in a drawer to its right edge, past the body's `px-6`.
  // `app-edge`: against the page's right edge, which keeps no scrollbar room (styles.css).
  page: 'app-edge lg:-my-8 lg:-mr-8 lg:min-h-[calc(100svh-4rem)] lg:border-l lg:bg-card lg:p-4 lg:[--side-gutter:calc(var(--spacing)*4)]',
  drawer:
    'lg:-mb-5 lg:self-stretch lg:border-l lg:pb-4 lg:pl-4 lg:[--side-gutter:calc(var(--spacing)*4)] lg:[--side-gutter-end:calc(var(--spacing)*6)]',
} as const;
// The two columns: in a drawer they fill the body's height, so the side column's rule reaches its bottom.
const COLUMNS = {
  page: 'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]',
  drawer:
    'grid items-start gap-6 lg:min-h-full lg:grid-cols-[minmax(0,1fr)_19rem]',
} as const;

function CompanyPageContent({
  companyId,
  presentation,
}: {
  readonly companyId: string;
  readonly presentation: 'page' | 'drawer';
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const location = useLocation();
  const navigate = useNavigate();
  const pagePath = useResolvedPath('.');
  const { reload: reloadList, afterDelete } =
    useOutletContext<ListOutletContext>();

  // Each tab shows only to who may view its records (design §2 "Controls and permissions").
  const contactsView = useCan({
    resource: { type: 'composite', id: 'support.contacts' },
    action: 'view',
  });
  const servicesView = useCan({
    resource: { type: 'composite', id: 'support.companyServices' },
    action: 'view',
  });
  const ticketsView = useCan({
    resource: { type: 'composite', id: 'support.tickets' },
    action: 'view',
  });
  const tasksView = useCan({
    resource: { type: 'composite', id: 'support.tasks' },
    action: 'view',
  });
  const companiesDelete = useCan({
    resource: { type: 'composite', id: 'support.companies' },
    action: 'delete',
  });
  const tabsPending =
    contactsView.isPending ||
    servicesView.isPending ||
    ticketsView.isPending ||
    tasksView.isPending;

  const [reloadCount, setReloadCount] = useState(0);
  const requestKey = `${companyId}:${reloadCount}`;
  const [result, setResult] = useState<{
    readonly key: string;
    readonly company?: CompanyDetail;
    readonly error?: unknown;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    const key = `${companyId}:${reloadCount}`;
    api
      .request<{ data: CompanyDetail }>({
        path: `companies/${encodeURIComponent(companyId)}`,
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          if (!controller.signal.aborted) setResult({ key, company: data });
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          setResult((old) => ({ key, company: old?.company, error }));
          // Gone: the list behind may still show it (guideline R3).
          if (statusOf(error) === 404) reloadList();
        },
      );
    return () => controller.abort();
  }, [api, companyId, reloadCount, reloadList]);

  const loading = result?.key !== requestKey;
  const error = loading ? undefined : result?.error;
  // An inline save answers the company without the counts and abilities; merged over the detail held.
  const [saved, setSaved] = useState<Company>();
  const [gone, setGone] = useState(false);
  const notFound = gone || statusOf(error) === 404;
  const loaded = result?.company;
  // A logo change answers the logo alone and leaves the company's version as it was, so it is held apart.
  const [logoChange, setLogoChange] = useState<{
    readonly logo: CompanyLogoValue | null;
  }>();
  const company = useMemo<CompanyDetail | undefined>(() => {
    const merged = loaded
      ? saved && saved.version >= loaded.version
        ? { ...loaded, ...saved }
        : loaded
      : undefined;
    return merged && logoChange ? { ...merged, logo: logoChange.logo } : merged;
  }, [loaded, saved, logoChange]);
  const onLogoChange = useCallback(
    (logo: CompanyLogoValue | null) => {
      setLogoChange({ logo });
      // The list behind shows the logo too.
      reloadList();
    },
    [reloadList],
  );

  const reloadCompany = useCallback(() => {
    setReloadCount((count) => count + 1);
    reloadList();
  }, [reloadList]);
  const onSaved = useCallback(
    (record: Company) => {
      setSaved(record);
      reloadList();
    },
    [reloadList],
  );
  const onNotFound = useCallback(() => {
    setGone(true);
    reloadList();
  }, [reloadList]);

  // The company detail has no file count: the Attachments tab reports it once it has read them.
  const [fileCount, setFileCount] = useState<number>();
  const reportFiles = useCallback((count: number) => setFileCount(count), []);
  const tabs: { readonly path: TabPath; readonly label: string }[] = [
    // First, so the page opens on the company's tickets.
    ...(ticketsView.can
      ? [{ path: 'tickets' as const, label: t('companies.tabs.tickets') }]
      : []),
    // After Tickets: tasks linked to the company's tickets (tasks design §3.9).
    ...(tasksView.can
      ? [{ path: 'tasks' as const, label: t('companies.tabs.tasks') }]
      : []),
    ...(contactsView.can
      ? [{ path: 'contacts' as const, label: t('companies.tabs.contacts') }]
      : []),
    ...(servicesView.can
      ? [{ path: 'services' as const, label: t('companies.tabs.services') }]
      : []),
    // The company's own files, for everyone who sees the company (attachments design §3.8).
    { path: 'attachments' as const, label: t('companies.tabs.attachments') },
  ];
  const openTicketCount = useListTotal(
    ticketsView.can
      ? `tickets?companyId=${encodeURIComponent(companyId)}&status=unfinished&page=1&pageSize=1`
      : null,
    reloadCount,
  );
  const counts: Record<TabPath, number | null | undefined> = {
    contacts: company?.contactCount,
    services: company?.serviceCount,
    tickets: company?.ticketCount,
    tasks: company?.taskCount,
    attachments: fileCount,
  };
  const isParentEntry =
    matchPath({ path: pagePath.pathname, end: true }, location.pathname) !==
    null;
  const currentTab = (
    ['contacts', 'services', 'tickets', 'tasks', 'attachments'] as const
  ).find(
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
  // After the list reloads, so the focus lands on a settled page.
  const focusTitle = useCallback(() => {
    requestAnimationFrame(() => titleElement?.focus());
  }, [titleElement]);
  const outletContext = useMemo<CompanyPageOutletContext | undefined>(
    () =>
      company === undefined
        ? undefined
        : { company, reloadCompany, focusTitle, reportFiles },
    [company, reloadCompany, focusTitle, reportFiles],
  );

  const [deleteOpen, setDeleteOpen] = useState(false);
  const notFoundRef = useRef<HTMLDivElement>(null);
  const onTab =
    currentTab !== undefined &&
    matchPath(
      { path: `${pagePath.pathname}/${currentTab}`, end: true },
      location.pathname,
    ) !== null;
  useEffect(() => {
    if (gone && onTab) notFoundRef.current?.focus();
  }, [gone, onTab]);

  if (isParentEntry) {
    // The page's own URL goes to the first tab the viewer may see, once the checks have answered (child-routes §4).
    if (tabsPending)
      return presentation === 'drawer' ? (
        <RouteDrawer
          title={t('companies.detail.title')}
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

  const shown = notFound ? undefined : company;
  const canDelete = Boolean(shown?.can.delete && companiesDelete.can);

  const typeLabel = shown?.type ? t(`companies.type.${shown.type}`) : null;
  const description = shown
    ? [
        typeLabel,
        t(`companies.status.${shown.status}`),
        shown.owner
          ? t('companies.detail.ownerLine', { name: shown.owner.name })
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined;

  const header = (
    <PageHeader
      // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button").
      back={<BackButton />}
      // The logo before the name; who may edit the company changes it from here.
      media={
        shown ? (
          <CompanyLogoControl
            company={shown}
            editable={shown.can.edit}
            onChange={onLogoChange}
          />
        ) : undefined
      }
      title={
        <span ref={setTitleElement} tabIndex={-1} className='outline-none'>
          {shown?.name ?? t('companies.detail.title')}
        </span>
      }
      description={description}
      titleBadge={<OpenTicketsBadge count={openTicketCount} />}
      // The company's own menu at the title line's right end; a tab's action sits in the tab row.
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
            <DropdownMenuContent align='end' className='w-auto min-w-40'>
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
  if (notFound || (error && !company)) {
    body = (
      <LoadError
        ref={notFoundRef}
        error={error}
        notFound={notFound}
        onRetry={() => setReloadCount((count) => count + 1)}
        notFoundAction={
          <Button
            variant='outline'
            size='sm'
            nativeButton={false}
            render={
              <Link
                replace
                to={{ pathname: '..', search: location.search }}
                relative='route'
              />
            }
          >
            {t('navigation.back')}
          </Button>
        }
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
        {/* The same side column as the company card it stands for. */}
        <div className={ASIDE[presentation]}>
          <DetailSkeleton />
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
            // Neither block may be seen: say so in its place (guideline S6).
            <p className='rounded-lg border border-dashed p-6 text-sm text-muted-foreground'>
              {t('companies.tabsDenied')}
            </p>
          ) : (
            // A tab's own action (New contact, New ticket, Add service) is in the tab's content, above its list.
            <div className='border-b pb-2'>
              <nav
                aria-label={t('companies.tabs.label')}
                className='flex flex-wrap gap-1'
              >
                {tabs.map((tab) => (
                  <NavLink
                    key={tab.path}
                    className={tabLinkClassName()}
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
        {/* Below the tabs on a narrow screen, beside them from lg up (design §3): there a white column from the top of
            the page to its bottom, against its right edge (the negative margins undo the page's padding). */}
        <aside className={ASIDE[presentation]}>
          <CompanyCard
            company={shown}
            onSaved={onSaved}
            onNotFound={onNotFound}
            contactsTo={{
              pathname: `${pagePath.pathname}/contacts`,
              search: location.search,
            }}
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
        company
          ? {
              name: company.name,
              path: `companies/${encodeURIComponent(company.id)}`,
            }
          : null
      }
      title={(name) => t('companies.delete.title', { name })}
      description={t('companies.delete.description')}
      success={(name) => t('companies.delete.success', { name })}
      refusals={{ COMPANY_IN_USE: t('companies.delete.inUse') }}
      onDeleted={() => {
        setDeleteOpen(false);
        // Back to the list, which refreshes and focuses its search box (design §6).
        afterDelete();
        void navigate(
          { pathname: '..', search: location.search },
          { relative: 'route', replace: true },
        );
      }}
      onUncertain={reloadCompany}
    />
  );

  if (presentation === 'drawer')
    return (
      <RouteDrawer
        className='sm:max-w-5xl'
        // The company's own page, on the tab shown here.
        pageTo={`/companies/${encodeURIComponent(companyId)}${currentTab ? `/${currentTab}` : ''}`}
        title={
          shown ? (
            // The logo before the name, as on the page; who may edit the company changes it from here too.
            <span className='flex items-center gap-2.5'>
              <CompanyLogoControl
                company={shown}
                editable={shown.can.edit}
                onChange={onLogoChange}
              />
              <span className='min-w-0'>{shown.name}</span>
            </span>
          ) : (
            t('companies.detail.title')
          )
        }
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
        {/* While the company loads or fails, the header stands alone above it. */}
        {shown ? null : header}
        {body}
      </PageContainer>
      {deleteDialog}
    </RouteChildPage>
  );
}
