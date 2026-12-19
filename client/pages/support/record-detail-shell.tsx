import { useTranslation } from '@nocobase/i18n/client';
import { MoreHorizontalIcon, Trash2Icon } from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
  useEffect,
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
  useResolvedPath,
} from 'react-router';

import { cn } from 'cn';
import { DetailsToggle, RecordPhoneBar } from './record-phone-bar.js';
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

import { DeleteDialog } from './delete-dialog.js';
import { LoadError } from './load-error.js';
import { OpenTicketsBadge } from './open-tickets-badge.js';
import { DetailSkeleton } from './skeletons.js';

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

type Props = {
  kind: 'companies' | 'contacts';
  presentation: 'page' | 'drawer';
  path: string;
  afterDelete: () => void;
  reload: () => void;
  error: unknown;
  retry: () => void;
  notFound: boolean;
  gone: boolean;
  isParentEntry: boolean;
  currentTab: string | undefined;
  setTitleElement: (element: HTMLSpanElement | null) => void;
  tabsPending: boolean;
  tabs: readonly { path: string; label: string }[];
  counts: Readonly<Record<string, number | null | undefined>>;
  openTicketCount: number | null;
  name: string | undefined;
  title: string;
  description: string | undefined;
  media: ReactNode;
  drawerTitle?: ReactNode;
  canDelete: boolean;
  children: ReactNode;
  outletContext: unknown;
};
function RecordTabs({ kind, presentation, tabsPending, tabs, counts }: Props) {
  const { t } = useTranslation();
  const location = useLocation();
  return (
    <>
      {' '}
      {tabsPending ? (
        <Skeleton className='h-8 w-48' />
      ) : tabs.length === 0 ? (
        <p className='rounded-lg border border-dashed p-6 text-sm text-muted-foreground'>
          {t(`${kind}.tabsDenied`)}
        </p>
      ) : (
        // Its rule runs to the column's edges, as the ruled list under it does; the tabs stay in line with the title.
        <div
          className={cn(
            '-mx-4 border-b px-4 pb-2 sm:-mx-6 sm:px-6',
            // A drawer's body is padded 6, the page 8.
            presentation === 'drawer' ? '' : 'md:-mx-8 md:px-8',
          )}
        >
          <nav
            aria-label={t(`${kind}.tabs.label`)}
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
    </>
  );
}

function useRecordHeader(
  {
    presentation,
    canDelete,
    title,
    description,
    media,
    openTicketCount,
    setTitleElement,
    name,
  }: Props,
  openDelete: () => void,
) {
  const { t } = useTranslation();
  const shown = name !== undefined;
  // Whether the side column stands beside the tabs (lg up), and, below that, whether its details are asked for.
  const wide = useMediaQuery('(min-width: 1024px)');
  const [detailsShown, setDetailsShown] = useState(false);
  // Below lg its own page has the phone's record bar, which shows the name once the title has gone up under it.
  const headRef = useRef<HTMLDivElement>(null);
  const titleAway = useTitleAway(headRef, presentation === 'page' && !wide);
  // Below lg its own page shows the side column in the tabs' place, through the details toggle in the title line, as
  // a company's, a ticket's and a task's page do; from lg up, and in a drawer, it stands beside them.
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
                  onClick={() => openDelete()}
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
  // Below lg, back, how many tickets are open, and the actions in a bar over the page, the name
  // under it at the page's width; the bar names the record once the name has gone up under it.
  const phoneBar =
    paneToggle && shown ? (
      <RecordPhoneBar
        back={<BackButton />}
        lead={<OpenTicketsBadge count={openTicketCount} />}
        actions={titleActions}
        title={title}
        titleAway={titleAway}
      />
    ) : null;
  const header = (
    <PageHeader
      // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button").
      back={phoneBar ? undefined : <BackButton />}
      // Centred on the name and the line under it.
      mediaAlign='center'
      media={media}
      title={
        <span ref={setTitleElement} tabIndex={-1} className='outline-none'>
          {title}
        </span>
      }
      description={description}
      titleBadge={
        phoneBar ? undefined : <OpenTicketsBadge count={openTicketCount} />
      }
      // In the phone's bar below lg; beside the title from lg up.
      titleActions={paneToggle ? undefined : titleActions}
    />
  );

  return { header, phoneBar, headRef, details, paneToggle };
}

function RecordBody(props: Props & ReturnType<typeof useRecordHeader>) {
  const {
    kind,
    presentation,
    name,
    error,
    notFound,
    retry,
    gone,
    currentTab,
    phoneBar,
    header,
    headRef,
    details,
    paneToggle,
    outletContext,
    children,
  } = props;
  const { t } = useTranslation();
  const location = useLocation();
  const pagePath = useResolvedPath('.');
  const notFoundRef = useRef<HTMLDivElement>(null);
  const onTab =
    currentTab !== undefined &&
    matchPath(
      { path: `${pagePath.pathname}/${currentTab}`, end: true },
      location.pathname,
    ) !== null;
  useEffect(() => {
    if (kind === 'companies' && gone && onTab) notFoundRef.current?.focus();
  }, [kind, gone, onTab]);

  let body: ReactElement;
  if (notFound || (error && name === undefined)) {
    body = (
      <LoadError
        ref={notFoundRef}
        error={error}
        notFound={notFound}
        onRetry={retry}
        notFoundAction={
          kind === 'companies' ? (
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
          ) : undefined
        }
      />
    );
  } else if (name === undefined) {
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
        {/* The same side column as the record card it stands for. */}
        <div className={ASIDE[presentation]}>
          <DetailSkeleton rows={kind === 'contacts' ? 8 : undefined} />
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
            <RecordTabs {...props} />{' '}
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
          {children}{' '}
        </aside>
      </div>
    );
  }

  return body;
}

function PendingDetail({ presentation, kind }: Props) {
  const { t } = useTranslation();
  return presentation === 'drawer' ? (
    <RouteDrawer title={t(`${kind}.detail.title`)} className='sm:max-w-5xl'>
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
}
export function RecordDetailShell(props: Props) {
  const {
    kind,
    presentation,
    name,
    title,
    drawerTitle,
    description,
    currentTab,
    isParentEntry,
    tabsPending,
    tabs,
    afterDelete,
    reload,
    path,
    canDelete,
  } = props;
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const layout = useRecordHeader(props, () => setDeleteOpen(true));
  if (isParentEntry) {
    // The page's own URL goes to the first tab the viewer may see, once the checks have answered (child-routes §4).
    if (tabsPending) return <PendingDetail {...props} />;
    if (tabs[0])
      return (
        <Navigate
          replace
          to={{ pathname: tabs[0].path, search: location.search }}
        />
      );
  }

  const body = <RecordBody {...props} {...layout} />;
  const deleteDialog = (
    <DeleteDialog
      open={deleteOpen}
      onOpenChange={setDeleteOpen}
      target={name === undefined ? null : { name, path }}
      title={(name) => t(`${kind}.delete.title`, { name })}
      description={t(`${kind}.delete.description`)}
      success={(name) => t(`${kind}.delete.success`, { name })}
      refusals={
        kind === 'companies'
          ? { COMPANY_IN_USE: t('companies.delete.inUse') }
          : undefined
      }
      onDeleted={() => {
        setDeleteOpen(false);
        // Back to the list, which refreshes and focuses its search box (design §6).
        afterDelete();
        void navigate(
          { pathname: '..', search: location.search },
          { relative: 'route', replace: true },
        );
      }}
      onUncertain={reload}
    />
  );

  if (presentation === 'drawer')
    return (
      <RouteDrawer
        className='sm:max-w-5xl'
        // The record's own page, on the tab shown here.
        pageTo={`/${path}${currentTab ? `/${currentTab}` : ''}`}
        title={drawerTitle ?? title}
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
        {/* While the record loads or fails, the header stands alone above it. */}
        {name === undefined ? layout.header : null}
        {body}
      </PageContainer>
      {deleteDialog}
    </RouteChildPage>
  );
}
