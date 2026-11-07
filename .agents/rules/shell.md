# Application shell

Read this before changing the layouts, header, sidebar, breadcrumbs, account menu or loading indicators under `client/layouts/`, `client/routing/` and `client/components/`.

## Breadcrumbs and layouts

Layouts own breadcrumb route context and render the current page's trail in the header after the sidebar toggle (`client/components/breadcrumbs.tsx`): the route trail by default, or the trail a page declares with `usePageBreadcrumb` from `@nocobase/app-client` when it names records. Pages do not render breadcrumbs themselves. `AppRouter` selects routes and layouts. See [pages and routes](../skills/nocobase-app-development/references/frontend/references/page.md) for each layout's scope.

The route-tree provider remembers each visited ancestor's query while its descendants are open. Default breadcrumbs and back links restore that query, including an empty one, instead of applying detail-only parameters to the list. Keep this provider mounted above page navigation. Explicit breadcrumb/back destinations remain application-owned. See the linked pages-and-routes reference for deep-link and reload fallbacks.

## Header and sidebar

`client/layouts/components/layout-header.tsx` is a presentation container accepting children. The sidebar is shadcn's Sidebar: `components/app-sidebar.tsx` wraps its provider, desktop icon mode and phone sheet, and `components/navigation-menu.tsx` draws the permission-filtered route tree with `SidebarMenu*`: a top-level group with no page of its own is a section, its entries always shown under a `SidebarGroupLabel` heading, while clickable parents and nested groups are controlled `Collapsible` sub-menus, and an item `client/lib/navigation-transform.ts` marks `section` deeper in the tree is a heading over its direct links inside that menu; a count beside an entry, such as unread items, is passed by the App layout in `NavigationMenu`'s `badges`, keyed by route name. Keep `client/components/ui/sidebar.tsx` as the shadcn CLI writes it except for removing its unused origin-wide `sidebar_state` cookie write; persistence belongs to the application-scoped preference. Customize from outside: widths go through the provider's `style` in spacing units, the phone sheet is rendered in `app-sidebar.tsx` with a translated title, and the provider's Ctrl/Cmd+B shortcut is stopped at `document`. The App layout owns menus, branding, permissions and redirects. Desktop icon mode hides top-level section headings and keeps their entries' icons, shows leaf labels as zero-delay tooltips and opens groups in hover and keyboard-focus popovers, preserving filtered navigation, parent-page links, nested groups and the selected group's highlight. Keep this behavior aligned across layouts. Desktop collapse state is shared through `useSidebarPreference` at `nocobase:sidebar:collapsed:app:<basename>` across layouts and tabs of the same application. `createApp(runtime)` provides a stable store using `runtime.basename`, with only empty/root and boundary slashes normalized; paths and case remain intact. Missing new keys default to expanded without migrating the old shared preference; whether the phone sheet is open stays local to each layout.

The header carries no Settings or Inbox entry. An application has no separate settings area: a page that configures something is an ordinary route in `client/routes.ts` with `navigation`, placed in the sidebar like any other page, for example under a Settings navigation group. `/inbox` is the sidebar's Inbox entry, right after Home. Application changes (commented in the source): `client/layouts/app-layout.tsx` reads its sidebar counts from `AppNavigationBadgesContext` (`client/layouts/app-navigation-badges.ts`, empty without a provider, so the layout needs no business services), and `client/routing/app-router.tsx` places `InboxNavigationBadges` (`client/pages/inbox/badge.tsx`) between `StaffOnly` and `AppLayout`: it provides the Inbox count (the approvals waiting on the viewer as approver, never unread notifications) and the Pending mail count (`client/pages/support/mail/pending-count.ts`, refreshed every minute and when the list changes), watches the approval queue's `support:inbox` topic on every staff page (refreshing only the decisions), and mounts the in-app plugin's refresh away from `/inbox`, where the inbox block mounts its own. It needs the application's QueryClient and realtime client, which `tests/client/client-shell.test.tsx` supplies.

`client/layouts/app-layout.tsx` also renders a notice above every page from `AppLayoutBannerContext` (`client/layouts/app-layout-banner.ts`), empty without a provider; the application provides the demo-data banner there (`.agents/rules/demo-data.md`).

The sidebar footer (`client/layouts/components/sidebar-footer.tsx`) shows the application's name and version on one line, the name truncating first — an application change from the template's two lines, commented in the source.

`client/lib/navigation-transform.ts` is the application-owned hook for customizing the permission-filtered navigation tree. The shared sidebar supports static section labels with direct links as well as collapsible groups.

Channels in System settings is one entry over several routes: the `supportChannels` group holds the overview at `/settings/channels` and the mailbox, Feishu, Slack, WhatsApp, Discord, Teams, WeChat, web form and API access pages at their own addresses. The overview's route asks for no permission (`authz: 'skip'`), so `channelNavigation` drops the entry for someone who may read none of the others, and the page says access is denied at a direct visit. Its portal switch is the `portal` settings record, under `support.workflows`: someone holding only that item can open the page but gets no menu entry, as the menu decides by the channel pages. Below the channel cards, the priority by impact (the `portalImpact` record, also under `support.workflows`) has a card of its own because the portal and the customer API share it.

All tickets opens every ticket and unfolds, as any menu does while a page of it is open, to Unassigned and Awaiting reply, then SLA risk and the five statuses under headings, beside My tickets, built in `ticketViewNavigation` of that file. The views stay one route, `/tickets/:view`, so moving between them keeps an open ticket mounted; separate routes would remount it. Each entry is that route at one value, and `activePath` (an application addition to `RouteNavigationItem`) is what selects it, since no route key tells the values apart. A status entry also has `activeSearch`, `status=` with the word `TICKET_STATUSES` gives it for an address (`postponed`, not the `scheduled` of the code); the list turns that into the seed's `substatusId` for the request. The view menu of the queue beside a ticket (`client/pages/support/tickets/detail/queue-bar.tsx`) offers the same entries, without the tags. My tickets is `TicketList` on a page of its own (`ownOnly`): its menu leaves out the entries that are not the viewer's own, and each choice stays on `/my-tickets`, with `?view=` and the request's `mine=true` for a view of work.

The Tags group is added by `ticketTagNavigation`, as tags are data: `client/pages/support/tickets/menu-tags.tsx`, a route above the staff shell, provides it through `AppNavigationItemsContext`. It is a section that opens at a click (`foldedByDefault`, an application addition drawn by `FoldedSection` in `client/layouts/components/navigation-menu.tsx`): this browser remembers how it was left, and it opens by itself on holding the page shown.

Navigation groups retain their expanded or collapsed state while the navigation tree stays mounted. Selecting a new page expands its ancestor groups without collapsing other groups; users can still collapse the active group manually.

## Account menu and session

Theme lives in the account menu as a submenu beside Language, rather than a separate header action. `client/theme/theme-settings.tsx` renders menu radio groups for color mode and theme preset; the existing theme providers own selection, persistence and restoration. Keep it inside `DropdownMenuContent` for pointer, touch and keyboard navigation.

The account menu checks Better Auth sign-out results before refreshing the session and shows a localized error toast for API or network failures. Preserve this behavior when upgrading the shell; navigation alone does not revoke a session.

The authorization provider clears the permission snapshot before rendering a new session. Route navigation and page guards subscribe to the authorization revision; preserve these checks when customizing the shell so account changes and permission updates take effect without a reload. Pending checks hide protected content, and failed checks deny access.

The account menu also has Notification settings (`/account/notifications`), the personal notification preferences, between the identity block and the language control: an application change in `client/layouts/components/user-menu.tsx`, because personal preferences belong with the account rather than in Settings.

The account menu language control in `client/layouts/components/language-switcher.tsx` uses a shadcn submenu with radio items. Render it inside `DropdownMenuContent` to preserve menu keyboard navigation and selection semantics.

## Branded loading

Use `Loading` for page or panel waits and `Spinner` (the shadcn-compatible adapter to `BrandSpinner`) for inline pending actions, uploads, and refresh indicators. Both share the stable NocoBase mark and orbit animation; do not introduce independent Lucide spinners for application loading. Keep skeletons for content placeholders and progress bars for determinate progress. `index.html` has the matching pre-JavaScript mark and must stay visually consistent. All animations respect reduced motion.

The shared list of shell behaviors to keep when customizing is in [customizing the shell](../skills/nocobase-app-development/references/frontend/references/shell.md).

The signed-in region waits in `client/routing/session-preparation.tsx` before mounting `AppLayout`: the authentication provider first reconnects active realtime subscriptions as the current session and waits for the open notification, including permission invalidation. A ten-second timeout shows a localized retry/sign-out screen. Keep this boundary inside `RequiredAuthentication`; guest login must remain reachable without realtime. Readiness is only for initial session preparation. Subsequent permission notifications and reconnects still use normal fail-closed route unmounting, including portal and effect cleanup.

## List context

Keep the identity-keyed `SessionPreparation` boundary: mounted private list conditions and ancestor query memory must be discarded when the signed-in user changes. Public list state uses `useTableUrlState`; tabbed datasets use `useListTabs`, with complete owned parameter keys and permission-filtered tabs. Follow the synchronized [list navigation rules](../skills/nocobase-app-development/references/frontend/references/child-routes.md#list-tab-breadcrumbs-and-private-conditions). Default back links use an empty ancestor query when no source visit exists; explicit return destinations remain application-owned.

## Access-denied page

`client/routing/client-route.tsx` names a denied page by the title the permission settings use for it — its `navigation` or `breadcrumb` title, or its entry in `client/pages/settings/page-permission-titles.ts` — and says `status.deniedPage` when it has none. The template printed the technical route name. Keep this when reconciling a template upgrade, and give a new route without a navigation or breadcrumb title an entry in `page-permission-titles.ts` (dialogs and URL tabs under a settings page included), so the denied page reads in words.

## Customer portal shell

The customer portal (Support portal) has its own shell, so customers never see the staff sidebar or any staff navigation. `client/routing/app-router.tsx` is changed for it, deliberately:

- Inside `RequiredAuthentication` → `SessionPreparation`, `PortalIdentityProvider` (`client/routing/portal-identity.tsx`) asks `GET /portal/session` once per signed-in user. The top-level route group named `portal` (path `/portal`, declared in `client/routes.ts`) renders in `PortalLayout` (`client/layouts/portal-layout.tsx`) behind `PortalOnly`; every other signed-in route renders in `AppLayout` behind `StaffOnly`, which sends a customer to `/portal/tickets/mine` before the staff shell mounts. The optional routes (`/device`) are wrapped by `StaffOnly` too.
- These guards are presentation only. Customer accounts hold no permission sets; the server refuses them every staff endpoint and authorizes `/portal/*` by the contact link.
- `PortalLayout` has no sidebar or breadcrumbs: a header with the whole NocoSupport logo (`AppBrand`, not compact; its `to` prop, an application addition, points it at `/portal`), a divider and the portal's name, the company, appearance and an account menu (Account and password, language, Sign out). It loads `GET /portal/me` once and provides it, and the access-ended page, through `PortalContext` (`client/layouts/portal-me.ts`).
- The sign-in pages follow the portal's needs: `client/pages/auth/login.tsx` always shows Forgot password, and `client/pages/auth/forgot-password.tsx` says whom to ask while self-service reset is off (no mail yet). Self-registration is off in configuration; `/register` stays as a route and redirects to `/login` (the template page already does).

When reconciling a template upgrade, keep the identity boundary, the two guards and the route split, or the staff shell will show to customers.

## Back button

This application departs from the template's guideline L6 at the user's request: the back button of a page below another one (a record's page, a covering child page, a long form) sits **to the left of the title**, not above it, and returns to the page the person **actually came from**, not to the record's list.

- Give `BackButton` to `PageHeader` as `back`; never render it on its own above the heading. It is an icon button with a tooltip and an accessible name ("Back" by default, or its children).
- `PageHeader`'s `titleActions` (an application addition in `client/components/page-header.tsx`) puts controls right after the title, outside the `h1`: a record page's More menu goes there, and an action that belongs to one tab goes in that tab's row rather than the header (the company page).
- `client/routing/history-trail.ts` and its recorder `HistoryTrail` (`history-trail-tracker.tsx`, mounted once in `client/routing/app-router.tsx`) records where each history position leads, in session storage. `BackButton` goes back to the nearest earlier entry outside the current page, its tabs and its overlays, so switching tabs or opening a dialog on the page does not add stops. `RouteOverlay` marks its path with `markOverlayPath`, and the walk passes over an overlay of another page too: leaving a drawer for a record's full page, Back returns to the page beneath the drawer, without the drawer.
- With no such entry known — the page opened directly, from a link or a new tab — it navigates to its `to` (the parent route with its remembered query by default) and replaces the history entry, as the template's button did.
- Keep the trail, the `back` slot and this placement when merging a newer template; the template's `BackButton` and `PageHeader` will not have them.

The page's scrolling area in `client/layouts/app-layout.tsx` carries `app-scroll` (`client/styles.css`): a thin scrollbar whose track is `--background`, so the brand tint of `app-brand-surface` does not show through the track beside full-width bands such as the company list's pinned title row.
