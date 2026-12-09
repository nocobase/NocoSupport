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

import { cn } from 'cn';
import { DetailsToggle, RecordPhoneBar } from '../../record-phone-bar.js';
import { BackButton } from '#components/back-button';
import { Loading } from '#components/loading';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RouteChildPage } from '#components/route-child-page';
import { RouteDrawer } from '#components/route-drawer';
import { useMediaQuery } from '#hooks/use-media-query';
import { useTitleAway } from '#hooks/use-title-away';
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

type TabPath = 'contacts' | 'services' | 'tickets' | 'attachments';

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
// From lg the gap to the side column is the page's own padding (8), so the tabs' rule and the ruled list, which reach
// past that padding to the column's edges, end at the side column's border rather than under it.
const COLUMNS = {
  page: 'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-x-8',
  drawer:
    // In a drawer its body's padding is 6, as the gap: the rules end at the side column there too.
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
  // Whether the side column stands beside the tabs (lg up), and, below that, whether its details are asked for.
  const wide = useMediaQuery('(min-width: 1024px)');
  const [detailsShown, setDetailsShown] = useState(false);
  // Below lg its own page has the phone's record bar, which shows the name once the title has gone up under it.
  const headRef = useRef<HTMLDivElement>(null);
  const titleAway = useTitleAway(headRef, presentation === 'page' && !wide);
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
  const companiesDelete = useCan({
    resource: { type: 'composite', id: 'support.companies' },
    action: 'delete',
  });
  const tabsPending =
    contactsView.isPending || servicesView.isPending || ticketsView.isPending;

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
    // No Tasks tab: a task belongs to tickets, not to the company, and opens from its ticket.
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
    attachments: fileCount,
  };
  const isParentEntry =
    matchPath({ path: pagePath.pathname, end: true }, location.pathname) !==
    null;
  const currentTab = (
    ['contacts', 'services', 'tickets', 'attachments'] as const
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

  // As the companies list names it: the short name, and under it the full name (when there is a short one) and the
  // industry. Its type, status and owner are in the side column's 资料.
  const shownName = shown ? (shown.shortName ?? shown.name) : undefined;
  const description = shown
    ? [
        shown.shortName ? shown.name : null,
        shown.industry ? t(`companies.industry.${shown.industry}`) : null,
      ]
        .filter(Boolean)
        .join(' · ') || undefined
    : undefined;

  // Below lg its own page shows the side column (资料, the customer portal) in the tabs' place, through the details
  // toggle in the title line, as a ticket's and a task's page do; from lg up, and in a drawer, it stands beside them.
  const paneToggle = presentation === 'page' && !wide;
  const details = paneToggle && detailsShown;
  const titleActions =
    paneToggle || canDelete ? (
      <>
        {/* The details toggle before the menu, as on a ticket's page. */}
        {paneToggle ? (
          <DetailsToggle
            shown={detailsShown}
            onToggle={() => setDetailsShown((shown) => !shown)}
          />
        ) : null}
        {canDelete ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant='ghost'
                  size='icon-sm'
                  className='-mr-1.5'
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
        ) : null}
      </>
    ) : undefined;
  // Below lg, as a ticket's and a task's page: back, how many tickets are open, and the actions in a bar over the page,
  // the name under it at the page's width; the bar names the company once the name has gone up under it.
  const phoneBar =
    paneToggle && shown ? (
      <RecordPhoneBar
        back={<BackButton />}
        lead={<OpenTicketsBadge count={openTicketCount} />}
        actions={titleActions}
        title={shownName ?? shown.name}
        titleAway={titleAway}
      />
    ) : null;
  const header = (
    <PageHeader
      // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button").
      back={phoneBar ? undefined : <BackButton />}
      // Centred on the name and the line under it.
      mediaAlign='center'
      // The logo before the name; who may edit the company changes it from here.
      media={
        shown ? (
          <CompanyLogoControl
            company={shown}
            editable={shown.can.edit}
            onChange={onLogoChange}
            size='xl'
          />
        ) : undefined
      }
      title={
        <span ref={setTitleElement} tabIndex={-1} className='outline-none'>
          {shownName ?? t('companies.detail.title')}
        </span>
      }
      description={description}
      titleBadge={
        phoneBar ? undefined : <OpenTicketsBadge count={openTicketCount} />
      }
      // The company's own menu at the title line's right end; a tab's action sits in the tab row.
      // In the phone's bar below lg; beside the title from lg up.
      titleActions={paneToggle ? undefined : titleActions}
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
      <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-x-8'>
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
          {phoneBar}
          {presentation === 'page' ? (
            // As high under the bar as a task's title from lg up (its column's head is padded 4, not the page's 8).
            <div ref={headRef} className='lg:-mt-4'>
              {header}
            </div>
          ) : null}
          <div className={cn('contents', details && 'hidden')}>
            {tabsPending ? (
              <Skeleton className='h-8 w-48' />
            ) : tabs.length === 0 ? (
              // Neither block may be seen: say so in its place (guideline S6).
              <p className='rounded-lg border border-dashed p-6 text-sm text-muted-foreground'>
                {t('companies.tabsDenied')}
              </p>
            ) : (
              // A tab's own action (New contact, New ticket, Add service) is in the tab's content, above its list.
              // Its rule runs to the column's edges, as the ruled list under it does; the tabs stay in line with the title.
              <div
                className={cn(
                  '-mx-4 border-b px-4 pb-2 sm:-mx-6 sm:px-6',
                  // A drawer's body is padded 6, the page 8.
                  presentation === 'drawer' ? '' : 'md:-mx-8 md:px-8',
                )}
              >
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
        </div>
        {/* Below the tabs on a narrow screen, beside them from lg up (design §3): there a white column from the top of
            the page to its bottom, against its right edge (the negative margins undo the page's padding). */}
        <aside
          className={cn(
            ASIDE[presentation],
            // On its own page below lg, only when the details are asked for.
            paneToggle && !details && 'hidden',
          )}
        >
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
              <span className='min-w-0'>{shownName ?? shown.name}</span>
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
