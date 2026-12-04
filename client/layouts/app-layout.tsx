import { useSyncServerLocale } from '@nocobase/app-plugin-i18n/client';
import { cn } from 'cn';
import {
  Fragment,
  useContext,
  useMemo,
  type ReactElement,
  type ReactNode,
} from 'react';
import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import { Outlet, useLocation } from 'react-router';

import { BrandWatermark } from '#components/brand-watermark';
import { Breadcrumbs } from '#components/breadcrumbs';
import { PageContainerClassContext } from '#components/page-container-context';

import { PersonalSettingsDialog } from '../routing/personal-settings-dialog.js';
import { RouteTreeProvider } from '../routing/route-context.js';
import { RouteLeaveBoundary } from '../routing/route-leave-boundary.js';

import {
  AppAsideOutlet,
  AppLayoutProviders,
  PageBreadcrumbProvider,
  PersonalSettingsBackground,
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
import { PersonalSettingsIdentity } from './components/personal-settings-identity.js';
import {
  buildPersonalSettingsNavigation,
  buildSettingsNavigation,
  useRouteNavigation,
  selectedNavigationId,
} from '../routing/route-navigation.js';
// Application change (`.agents/rules/shell.md`): the sidebar's counts come from the application, above the layout.
import { AppLayoutBannerContext } from './app-layout-banner.js';
import { AppNavigationBadgesContext } from './app-navigation-badges.js';
import { AppNavigationItemsContext } from './app-navigation-items.js';
import { SETTINGS_HOME } from '../lib/navigation-transform.js';
import {
  isPersonalSettingsPath,
  isSettingsPath,
  useRememberSettingsReturn,
  withSettingsShell,
} from '../routing/settings-shell.js';

export interface AppLayoutProps {
  readonly routes: readonly AppClientRegisteredRoute[];
}

export function AppLayout({
  routes: registered,
}: AppLayoutProps): ReactElement {
  // The browser decides what it renders; this tells the server the same language so its messages match.
  useSyncServerLocale();

  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  // The router already gathers settings pages under the Settings group; a layout given the registered routes does too.
  const routes = useMemo(() => withSettingsShell(registered), [registered]);
  const { items, denied, loading } = useRouteNavigation(routes);
  const access = useMemo(() => ({ denied, loading }), [denied, loading]);
  const extendMenu = useContext(AppNavigationItemsContext);
  // Personal settings pages replace the application's menu with their own, the way back first; they open from the
  // account menu. System settings is a group of the menu (below).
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
  // Application change (`.agents/rules/shell.md`): only personal settings replace the application's menu with their
  // own. System settings unfold in it instead (decided 2026-11-30): the System settings entry, after the business
  // sections, is a group whose categories are headings over their pages, as the settings menu had them, and a
  // settings page keeps the business menu, the entry open on it.
  const inSystemSettings = inSettings && !inPersonalSettings;
  const personalItems = useMemo(
    () =>
      !inPersonalSettings || loading
        ? []
        : buildPersonalSettingsNavigation(routes, denied),
    [inPersonalSettings, loading, routes, denied],
  );
  const settingsChildren = useMemo(
    () =>
      loading
        ? []
        : buildSettingsNavigation(routes, denied).map((category) => ({
            ...category,
            section: true,
          })),
    [loading, routes, denied],
  );
  const businessItems = useMemo(
    () =>
      items.map((item) =>
        item.route.name === SETTINGS_HOME && settingsChildren.length
          ? {
              ...item,
              // A row that opens and closes the group, as a group without a page of its own is: the settings home
              // opens nothing the group does not list.
              route: { ...item.route, componentLoader: undefined },
              activeRouteKeys: undefined,
              children: settingsChildren,
            }
          : item,
      ),
    [items, settingsChildren],
  );
  const menuItems = inPersonalSettings ? personalItems : businessItems;
  const selectedKey = selectedNavigationId(
    routes,
    pathname,
    denied,
    search,
    // Application change: the layout's own additions to its menu (the ticket tags), the settings pages on one of
    // them, and the personal settings menu on its own.
    inPersonalSettings
      ? personalItems
      : inSystemSettings
        ? settingsChildren
        : extendMenu,
  );
  const badges = useContext(AppNavigationBadgesContext);
  const banner = useContext(AppLayoutBannerContext);
  const navigationLabel = inPersonalSettings
    ? t('settings.personal.navigation')
    : t('navigation.label', { defaultValue: 'Application navigation' });

  return (
    // The shell owns the business route tree used by its pages and navigation; the plugins' layout providers wrap all
    // of it, so the header, the pages and the asides share them.
    <AppLayoutProviders>
      <RouteTreeProvider routes={routes} access={access}>
        <PageBreadcrumbProvider>
          <AppSidebarProvider>
            {/* Application change (`.agents/rules/shell.md`): the global search, beside the brand, first in the
                collapsed sidebar, and on ⌘K / Ctrl K. */}
            <GlobalSearchProvider>
              <AppSidebar
                action={<SearchBrandButton />}
                label={navigationLabel}
                footer={<AppSidebarFooter />}
              >
                {inPersonalSettings ? <SettingsBack /> : null}
                {inPersonalSettings ? <PersonalSettingsIdentity /> : null}
                <NavigationMenu
                  items={inPersonalSettings ? menuItems : extendMenu(menuItems)}
                  label={navigationLabel}
                  selectedKey={selectedKey}
                  before={inPersonalSettings ? undefined : <SearchNavButton />}
                  badges={badges}
                />
              </AppSidebar>
              <div className='group/shell flex min-w-0 flex-1 flex-col'>
                {/* Application change: a little lower on a phone, where every row of height counts (13 rather than 16). */}
                <LayoutHeader className='sticky top-0 z-40 justify-between max-md:h-13'>
                  <div className='flex min-w-0 items-center gap-3'>
                    <AppSidebarToggle />
                    {/* Application change: on a phone, where the sidebar and its brand are folded away, the logo close
                        after the toggle, leading home as the sidebar's brand does and as the portal's header shows it,
                        at the sidebar's 18px, the height the logo guideline gives a signed-in page's corner, below which
                        the small version's light word blurs. */}
                    <span className='-ml-2 flex shrink-0 md:hidden'>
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
                  <HeaderActions />
                </LayoutHeader>
                {/* The content row: the page, and beside it the asides plugins register, which take the width they need
                    while the page narrows. */}
                <div className='relative flex min-h-0 flex-1'>
                  <main className='app-brand-surface relative isolate min-h-0 min-w-0 flex-1 overflow-hidden'>
                    <BrandWatermark className='-z-10' />
                    {/* main only positions; the page scrolls in here, so a child page layer laid over main is neither
                        moved by the page's scrolling nor stretched by its height. */}
                    {/* Application change (`.agents/rules/shell.md`): `app-scroll` marks the page's scrolling area for
                        `use-stuck`; its bar is the global one, shown while scrolling. */}
                    <div className='app-scroll h-full overflow-y-auto'>
                      {/* Application change (`.agents/rules/shell.md`): the application's notice above every page. */}
                      {banner}
                      <Background>
                        <RememberSettingsReturn inSettings={inSettings} />
                        {/* Application change (`.agents/rules/shell.md`): every page of System settings keeps to the
                            settings column, lists and covering pages included, without asking for it itself. */}
                        <PageContainerClassContext.Provider
                          value={inSettings ? settingsPage : undefined}
                        >
                          {/* Application change (`.agents/rules/shell.md`): and no page of System settings is wider
                              than the column, whatever frames it, a plugin's page included: the column holds the page
                              itself here, so one that takes no width option stays in it too. */}
                          <SettingsColumn active={inSystemSettings}>
                            <RouteLeaveBoundary hidden={loading}>
                              <Outlet />
                            </RouteLeaveBoundary>
                          </SettingsColumn>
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
      </RouteTreeProvider>
    </AppLayoutProviders>
  );
}

function RememberSettingsReturn({
  inSettings,
}: {
  readonly inSettings: boolean;
}): null {
  // The layout's own answer for this location, so a page the application owns under a disabled surface is remembered.
  useRememberSettingsReturn(() => inSettings);
  return null;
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
