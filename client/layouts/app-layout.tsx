import { useSyncServerLocale } from '@nocobase/app-plugin-i18n/client';
import { cn } from 'cn';
import {
  Fragment,
  useContext,
  useMemo,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from 'react';
import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import { Outlet, useLocation } from 'react-router';

import { BrandWatermark } from '#components/brand-watermark';
import { Breadcrumbs } from '#components/breadcrumbs';
import { NetworkStatusBar } from '#components/network-status-bar';
import { PageContainerClassContext } from '#components/page-container-context';

import { PersonalSettingsDialog } from '../routing/personal-settings-dialog.js';
import { ThemeAccountSync } from '../theme/theme-account.js';
import { RouteTreeProvider } from '../routing/route-context.js';
import { RouteLeaveBoundary } from '../routing/route-leave-boundary.js';

import {
  AppAsideOutlet,
  AppLayoutProviders,
  PageBreadcrumbProvider,
  PersonalSettingsBackground,
  resolveMenuTitle,
  resolveSettingsMenu,
  RouteSidebarContext,
  useMenuFolds,
} from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { AppBrand } from './components/app-brand.js';
import { LayoutHeader } from './components/layout-header.js';
import {
  AppSidebar,
  AppSidebarProvider,
  AppSidebarToggle,
} from './components/app-sidebar.js';
import { NavigationMenu } from './components/navigation-menu.js';
import { HeaderActions } from './components/header-actions.js';
import {
  GlobalSearchProvider,
  SearchBrandButton,
  SearchNavButton,
} from '../pages/support/global-search.js';
import { settingsPage } from '../pages/support/settings-layout.js';
import { AppSidebarFooter } from './components/sidebar-footer.js';
import { SettingsBack } from './components/settings-back.js';
import { SettingsNavigation } from './components/settings-navigation.js';
import { SettingsTop } from './components/settings-top.js';
import {
  personalSettingsMenu,
  systemSettingsMenu,
} from '../config/settings-menu.js';
import { brandImageSrc } from '#lib/brand-image';
import { useShellConfig } from '#lib/shell-config';
import { PersonalSettingsIdentity } from './components/personal-settings-identity.js';
import {
  RouteSidebarContent,
  RouteSidebarFooterItems,
  RouteSidebarTop,
} from './components/route-sidebar-controls.js';
import {
  buildPersonalSettingsNavigation,
  buildRouteSidebarNavigation,
  buildSettingsNavigation,
  collapseRouteSidebars,
  findActiveRouteSidebar,
  matchRouteTree,
  useRouteNavigation,
  selectedNavigationId,
} from '../routing/route-navigation.js';
// Application change (`.agents/rules/shell.md`): the sidebar's counts come from the application, above the layout.
import { AppNavigationBadgesContext } from './app-navigation-badges.js';
import { AppNavigationItemsContext } from './app-navigation-items.js';
import { SETTINGS_HOME } from '../lib/navigation-transform.js';
import {
  isPersonalSettingsPath,
  isSettingsPath,
  SidebarReturnContext,
  useSidebarReturn,
  type SidebarReturnArea,
  withSettingsShell,
} from '../routing/settings-shell.js';

// The width the shell gives its pages, published to them so a child page layer keeps the same width. Outside the
// shell the variable is unset, so a layer in a standalone page (`layout: 'none'`) spans the width that page gives it.
const CONTENT_WIDTH = {
  '--app-layout-content-width': 'var(--app-content-max-width)',
} as CSSProperties;
const FULL_WIDTH = { '--app-layout-content-width': 'none' } as CSSProperties;

export interface AppLayoutProps {
  readonly routes: readonly AppClientRegisteredRoute[];
}

export function AppLayout({
  routes: registered,
}: AppLayoutProps): ReactElement {
  // The browser decides what it renders; this tells the server the same language so its messages match.
  useSyncServerLocale();

  const { t, i18n } = useTranslation();
  const { pathname, search } = useLocation();
  // `client.systemSettings.entry` and `client.app.watermark` from config.yml, rendered into the page.
  const { systemSettings, brand } = useShellConfig();
  // The router already gathers settings pages under the Settings group; a layout given the registered routes does too.
  const routes = useMemo(() => withSettingsShell(registered), [registered]);
  const { items, denied, loading } = useRouteNavigation(routes);
  const access = useMemo(() => ({ denied, loading }), [denied, loading]);
  const extendMenu = useContext(AppNavigationItemsContext);
  // System and personal settings pages replace the application's menu with their own, the way back first; elsewhere
  // the single System settings entry stands apart at the bottom of the menu, and personal settings open from the
  // account menu.
  const hasPersonalSettings = routes.some(
    (route) => route.surface === 'personalSettings',
  );
  const Background = hasPersonalSettings
    ? PersonalSettingsBackground
    : Fragment;
  const inPersonalSettings =
    hasPersonalSettings && isPersonalSettingsPath(pathname);
  const inSettings =
    (routes.some((route) => route.surface === 'systemSettings') &&
      isSettingsPath(pathname)) ||
    inPersonalSettings;
  const settingsItems = useMemo(
    () =>
      !inSettings || loading
        ? []
        : inPersonalSettings
          ? buildPersonalSettingsNavigation(routes, denied)
          : buildSettingsNavigation(routes, denied),
    [inSettings, inPersonalSettings, loading, routes, denied],
  );
  const settingsEntry = items.filter(
    (item) => item.route.name === SETTINGS_HOME,
  );
  // Application change (`.agents/rules/shell.md`): below the settings surfaces, a route declaring `sidebar` swaps
  // the main menu for its own subtree's menu, and is one entry of the main menu. No registered route does now.
  const activeSidebarRoute = useMemo(
    () => (inSettings ? undefined : findActiveRouteSidebar(routes, pathname)),
    [inSettings, routes, pathname],
  );
  const inAlternateSidebar = inSettings || Boolean(activeSidebarRoute);
  // A route sidebar with its own content (`sidebar.contentLoader`, the mailboxes) draws it in place of the menu of its
  // children.
  const sidebarContentLoader = activeSidebarRoute?.sidebar?.contentLoader;
  const sidebarItems = useMemo(
    () =>
      activeSidebarRoute && !sidebarContentLoader && !loading
        ? buildRouteSidebarNavigation(activeSidebarRoute, denied, routes)
        : [],
    [activeSidebarRoute, sidebarContentLoader, loading, denied, routes],
  );
  const backLabel = activeSidebarRoute?.sidebar?.backLabel;
  const sidebarBackLabel =
    activeSidebarRoute && backLabel !== undefined
      ? resolveMenuTitle(
          backLabel,
          t,
          i18n.language,
          activeSidebarRoute.packageName,
        )
      : undefined;
  const menuItems = useMemo(
    () =>
      inSettings
        ? settingsItems
        : collapseRouteSidebars(
            items.filter((item) => item.route.name !== SETTINGS_HOME),
          ),
    [inSettings, settingsItems, items],
  );
  const selectedKey = selectedNavigationId(
    routes,
    pathname,
    denied,
    search,
    // Application change: the layout's own additions to its menu (the ticket tags), but not to the settings menu.
    inSettings
      ? settingsItems
      : activeSidebarRoute
        ? sidebarItems
        : (navigation) => extendMenu(collapseRouteSidebars([...navigation])),
  );
  const badges = useContext(AppNavigationBadgesContext);
  const inSystemSettings = inSettings && !inPersonalSettings;
  const sidebarArea: SidebarReturnArea = inPersonalSettings
    ? 'personalSettings'
    : inSystemSettings
      ? 'systemSettings'
      : activeSidebarRoute
        ? `workspace:${activeSidebarRoute.id}`
        : 'app';
  const sidebarReturnTo = useSidebarReturn(sidebarArea);
  const settingsMenuNodes = useMemo(
    () =>
      inSettings
        ? resolveSettingsMenu(
            settingsItems,
            inPersonalSettings ? personalSettingsMenu : systemSettingsMenu,
          )
        : [],
    [inSettings, inPersonalSettings, settingsItems],
  );
  // The System settings search lives above the menu, outside its scrolling; leaving System settings clears it.
  const [settingsQuery, setSettingsQuery] = useState('');
  if (!inSystemSettings && settingsQuery) setSettingsQuery('');
  // What the viewer folded, held here because the phone's sheet unmounts its menu each time it closes; each settings
  // area keeps its own.
  const systemFolds = useMenuFolds(
    inSystemSettings ? settingsMenuNodes : [],
    inSystemSettings ? selectedKey : undefined,
  );
  const personalFolds = useMenuFolds(
    inPersonalSettings ? settingsMenuNodes : [],
    inPersonalSettings ? selectedKey : undefined,
  );
  // A page within the theme's maximum content width unless its route spans the whole column (`layout: 'fullWidth'`).
  const fullWidth = useMemo(
    () =>
      matchRouteTree(routes, pathname)?.some(
        ({ route }) => route.layout === 'fullWidth',
      ) ?? false,
    [routes, pathname],
  );
  const sidebarTitle =
    activeSidebarRoute?.navigation?.title ??
    activeSidebarRoute?.breadcrumb?.title;
  const navigationLabel = inPersonalSettings
    ? t('settings.personal.navigation')
    : inSettings
      ? t('settings.navigation', { defaultValue: 'Settings navigation' })
      : activeSidebarRoute && sidebarTitle
        ? t(sidebarTitle, {
            ns: activeSidebarRoute.packageName,
            defaultValue: sidebarTitle,
          })
        : t('navigation.label', { defaultValue: 'Application navigation' });

  const sidebarHeaderTitle = inPersonalSettings
    ? t('settings.personal.title')
    : inSettings
      ? t('settings.title')
      : activeSidebarRoute
        ? sidebarTitle
          ? navigationLabel
          : (sidebarBackLabel ?? t('settings.back', { defaultValue: 'Back' }))
        : undefined;

  return (
    // The shell owns the business route tree used by its pages and navigation; the plugins' layout providers wrap all
    // of it, so the header, the pages and the asides share them.
    <AppLayoutProviders>
      {/* The signed-in person's saved color mode and preset; choices made in the shell are saved to their account. */}
      <ThemeAccountSync />
      <RouteTreeProvider routes={routes} access={access}>
        <RouteSidebarContext.Provider value={activeSidebarRoute?.id}>
          <SidebarReturnContext.Provider value={sidebarReturnTo}>
            <PageBreadcrumbProvider>
              <AppSidebarProvider>
                {/* Application change (`.agents/rules/shell.md`): the global search, beside the brand, first in the
                collapsed sidebar, and on ⌘K / Ctrl K. */}
                <GlobalSearchProvider>
                  <AppSidebar
                    // System and personal settings carry the template's header, Back with the title and the mark: no search.
                    action={
                      inPersonalSettings || inSettings ? undefined : (
                        <SearchBrandButton />
                      )
                    }
                    label={navigationLabel}
                    workspace={activeSidebarRoute?.id}
                    header={
                      sidebarHeaderTitle !== undefined ? (
                        <SettingsBack
                          active
                          title={sidebarHeaderTitle}
                          label={sidebarBackLabel}
                        />
                      ) : undefined
                    }
                    // Settings and route sidebars keep the search, identity or primary action in view above their menu.
                    top={
                      inPersonalSettings ? (
                        <PersonalSettingsIdentity detail='email' />
                      ) : inSettings ? (
                        <SettingsTop
                          query={settingsQuery}
                          onQueryChange={setSettingsQuery}
                          showBack={false}
                        />
                      ) : activeSidebarRoute ? (
                        <RouteSidebarTop
                          key={activeSidebarRoute.id}
                          sidebarRoute={activeSidebarRoute}
                          showBack={false}
                        />
                      ) : undefined
                    }
                    footer={
                      <>
                        {/* The System settings entry stays in view at the bottom of the sidebar, outside the scrolling menu. */}
                        {activeSidebarRoute ? (
                          <RouteSidebarFooterItems
                            sidebarRoute={activeSidebarRoute}
                          />
                        ) : null}
                        {!inAlternateSidebar &&
                        systemSettings.entry === 'sidebar' &&
                        settingsEntry.length ? (
                          <div className='app-navigation shrink-0 border-t border-sidebar-border'>
                            <NavigationMenu
                              items={settingsEntry}
                              label={t('settings.title')}
                              selectedKey={undefined}
                            />
                          </div>
                        ) : null}
                        <AppSidebarFooter />
                      </>
                    }
                  >
                    {/* Application change: the application's own menu is drawn by `NavigationMenu`, whose sections, folds and
                    summed counts the template's composed menu (`client/config/app-menu.ts`) has no place for. */}
                    {inSettings ? (
                      <SettingsNavigation
                        // Each settings area starts with its own folded containers.
                        key={inPersonalSettings ? 'personal' : 'system'}
                        nodes={settingsMenuNodes}
                        label={navigationLabel}
                        selectedKey={selectedKey}
                        query={inSystemSettings ? settingsQuery : ''}
                        folds={inPersonalSettings ? personalFolds : systemFolds}
                      />
                    ) : activeSidebarRoute && sidebarContentLoader ? (
                      <RouteSidebarContent
                        key={activeSidebarRoute.id}
                        sidebarRoute={activeSidebarRoute}
                        contentLoader={sidebarContentLoader}
                      />
                    ) : activeSidebarRoute ? (
                      <NavigationMenu
                        // Each route sidebar starts with its own folded containers.
                        key={activeSidebarRoute.id}
                        items={sidebarItems}
                        label={navigationLabel}
                        selectedKey={selectedKey}
                        badges={badges}
                      />
                    ) : (
                      <NavigationMenu
                        items={extendMenu(menuItems)}
                        label={navigationLabel}
                        selectedKey={selectedKey}
                        before={<SearchNavButton />}
                        badges={badges}
                      />
                    )}
                  </AppSidebar>
                  {/* The template's column, which `client.layout.sidebarVariant: inset` raises as a card beside the sidebar. */}
                  <div
                    data-slot='sidebar-inset'
                    className='group/shell relative flex min-h-0 min-w-0 flex-1 flex-col bg-background md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:overflow-hidden md:peer-data-[variant=inset]:rounded-xl md:peer-data-[variant=inset]:bg-card md:peer-data-[variant=inset]:shadow-sm md:peer-data-[variant=inset]:ring-1 md:peer-data-[variant=inset]:ring-border md:peer-data-[variant=inset]:[--background:var(--card)] md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-2'
                  >
                    {/* Application change: a little lower on a phone, where every row of height counts (13 rather than 16). */}
                    <LayoutHeader className='sticky top-0 z-40 justify-between gap-2 max-md:h-13'>
                      <div className='flex min-w-0 items-center gap-3'>
                        <AppSidebarToggle />
                        {/* Application change: on a phone, where the sidebar and its brand are folded away, the logo close
                        after the toggle, leading home as the sidebar's brand does and as the portal's header shows it,
                        at the sidebar's 18px, the height the logo guideline gives a signed-in page's corner, below which
                        the small version's light word blurs. Where the header has less width than that, as beside the
                        Demo Mode entry on a narrow phone, the logo draws smaller rather than running under the actions,
                        as NocoCRM's does (app-brand.tsx). */}
                        <span className='-ml-3 flex min-w-0 md:hidden'>
                          <AppBrand />
                        </span>
                        <div className='hidden h-5 w-px shrink-0 bg-border md:block' />
                        {/* The current page's trail: the route tree's, or the one the page declares (`usePageBreadcrumb`).
                        Application change: on a phone it keeps only the arrow back to the parent page, as the page's
                        own title names it just below, and not that while the page shows its own back button
                        (`data-page-back`, `client/components/page-header.tsx`). */}
                        <Breadcrumbs
                          denied={denied}
                          className='max-md:[&_[data-slot=breadcrumb-page]]:hidden max-md:group-has-[[data-page-back]]/shell:[&_[data-parent-arrow]]:hidden'
                        />
                      </div>
                      {/* System settings is the built-in `systemSettings` header action: shown by default with
                      `entry: header`, otherwise only where `headerActionsMenu` names it. */}
                      <HeaderActions
                        systemSettings={
                          settingsEntry.length === 0
                            ? false
                            : systemSettings.entry === 'header'
                              ? 'default'
                              : 'optional'
                        }
                      />
                    </LayoutHeader>
                    {/* A lasting network problem, in the column's flow below the header: the content row below gives up its
                    height, so the notice never covers the navigation, the page or its sticky action bars. */}
                    <NetworkStatusBar />
                    {/* The content row: the page, and beside it the asides plugins register, which take the width they need
                    while the page narrows. */}
                    <div className='relative flex min-h-0 flex-1'>
                      <main className='app-brand-surface relative isolate min-h-0 min-w-0 flex-1 overflow-hidden'>
                        {brand.watermark ? (
                          <BrandWatermark
                            className='-z-10'
                            {...(brand.watermark.kind === 'image'
                              ? { src: brandImageSrc(brand.watermark.url) }
                              : {})}
                          />
                        ) : null}
                        {/* main only positions; the page scrolls in here, so a child page layer laid over main is neither
                        moved by the page's scrolling nor stretched by its height. */}
                        {/* Application change (`.agents/rules/shell.md`): `app-scroll` marks the page's scrolling area for
                        `use-stuck`; its bar is the global one, shown while scrolling. */}
                        <div className='app-scroll h-full overflow-y-auto'>
                          <Background>
                            {/* Application change (`.agents/rules/shell.md`): every page of System settings keeps to the
                            settings column, lists and covering pages included, without asking for it itself. */}
                            <PageContainerClassContext.Provider
                              value={inSettings ? settingsPage : undefined}
                            >
                              {/* Application change (`.agents/rules/shell.md`): and no page of System settings is wider
                              than the column, whatever frames it, a plugin's page included: the column holds the page
                              itself here, so one that takes no width option stays in it too. */}
                              {/* Every page, a plugin's included, renders here: this is where it takes the theme's maximum
                              content width (`--app-content-max-width`, none in Support's themes), or the whole column
                              on a full-width route. The child page layers inside it re-apply the same width. It stays
                              unpositioned, so those layers keep anchoring to main, and full height, so a page can fill
                              it. */}
                              <div
                                className='mx-auto h-full w-full max-w-(--app-layout-content-width)'
                                data-slot='app-content'
                                style={fullWidth ? FULL_WIDTH : CONTENT_WIDTH}
                              >
                                <SettingsColumn active={inSystemSettings}>
                                  <RouteLeaveBoundary hidden={loading}>
                                    <Outlet />
                                  </RouteLeaveBoundary>
                                </SettingsColumn>
                              </div>
                            </PageContainerClassContext.Provider>
                          </Background>
                        </div>
                      </main>
                      <AppAsideOutlet />
                    </div>
                  </div>
                  {hasPersonalSettings && <PersonalSettingsDialog />}
                </GlobalSearchProvider>
              </AppSidebarProvider>
            </PageBreadcrumbProvider>
          </SidebarReturnContext.Provider>
        </RouteSidebarContext.Provider>
      </RouteTreeProvider>
    </AppLayoutProviders>
  );
}

/**
 * Application change (`.agents/rules/shell.md`): the System settings column around the page, at the width of
 * `settingsPage` and the full height a full-height page (the Database Explorer) measures from; elsewhere the page as
 * it is, with no element added.
 */
function SettingsColumn({
  active,
  children,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
}): ReactElement {
  return active ? (
    <div
      data-settings-column=''
      // A plugin page's own title is set to the size and face every other page's title has (`PageHeader`,
      // `font-heading text-2xl`): the Mail plugin's at `text-3xl` (1.0.0-beta.29, Studio PM-1916), and the
      // Notification plugin's at `text-xl` without the heading face (2.0.0-beta.10). Remove each once its plugin's own
      // title matches.
      className={cn(
        'mx-auto h-full w-full max-w-page',
        '[&_h1.text-3xl]:text-2xl',
        '[&_h1.text-xl:not(.font-heading)]:font-heading [&_h1.text-xl:not(.font-heading)]:text-2xl [&_h1.text-xl:not(.font-heading)]:tracking-[-0.035em]',
        // And a plugin page framed at `sm:p-6` alone (the Notification plugin's) takes every page's `md:p-8`, so its
        // title lines up with theirs.
        "md:[&>[class~='sm:p-6']:not([class~='md:p-8'])]:p-8",
      )}
    >
      {children}
    </div>
  ) : (
    <>{children}</>
  );
}
