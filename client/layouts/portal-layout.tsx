import {
  getAvatarInitials,
  PageBreadcrumbProvider,
  useToaster,
} from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useAuthenticationErrorResolver } from '@nocobase/app-plugin-authentication/client/actions';
import { useSyncServerLocale } from '@nocobase/app-plugin-i18n/client';
import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import { useTranslation } from '@nocobase/i18n/client';
import { KeyRoundIcon, LogOut } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Outlet, useNavigate } from 'react-router';

import { BrandWatermark } from '#components/brand-watermark';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Skeleton } from '#components/ui/skeleton';
import { TooltipProvider } from '#components/tooltip';
import { useListData } from '#hooks/use-list-data';

import { RouteTreeProvider } from '../routing/route-context.js';
import { ThemeSettings } from '../theme/index.js';
import { AppBrand } from './components/app-brand.js';
import { LanguageSwitcher } from './components/language-switcher.js';
import { LayoutHeader } from './components/layout-header.js';
import {
  isAccessDenied,
  isPortalClosed,
  PortalContext,
  type PortalContextValue,
  type PortalMe,
} from './portal-me.js';

export interface PortalLayoutProps {
  readonly routes: readonly AppClientRegisteredRoute[];
}

/**
 * The customer portal's shell (portal design §3.1): no sidebar, no breadcrumbs, no staff actions — a header with the
 * brand, the portal's name and the company, appearance and the account menu. It loads `GET /portal/me` once for
 * the pages below and shows the access-ended page when the portal refuses the person.
 */
export function PortalLayout({ routes }: PortalLayoutProps): ReactElement {
  useSyncServerLocale();
  const { t } = useTranslation();
  const request = useListData<{ data: PortalMe }>('portal/me');
  const { reload } = request;
  const [ended, setEnded] = useState(false);
  // Read again, so the page says why: the portal closed meanwhile, or this person's access ended.
  const accessEnded = useCallback(() => {
    setEnded(true);
    reload();
  }, [reload]);
  const reopened = useCallback(() => {
    setEnded(false);
    reload();
  }, [reload]);
  const closed = isPortalClosed(request.error);
  const denied = ended || isAccessDenied(request.error);
  const me = request.data?.data;
  const value = useMemo<PortalContextValue>(
    () => ({
      me,
      meError: request.error,
      reloadMe: reload,
      accessEnded,
    }),
    [me, request.error, reload, accessEnded],
  );
  useEffect(() => {
    document.title = t('portal.header.title');
  }, [t]);

  return (
    <RouteTreeProvider routes={routes}>
      <PageBreadcrumbProvider>
        <PortalContext.Provider value={value}>
          <div className='flex min-h-svh flex-col bg-background'>
            <LayoutHeader className='sticky top-0 z-40 justify-between gap-3'>
              <div className='flex min-w-0 items-center gap-3'>
                {/* The whole NocoSupport logo, then the portal's name after a divider. */}
                <AppBrand to='/portal' />
                {/* A plain decorative rule: the Separator primitive stretches to the header's height. */}
                <span
                  aria-hidden='true'
                  className='h-4 w-px shrink-0 bg-border'
                />
                <span className='truncate text-sm font-medium'>
                  {t('portal.header.title')}
                </span>
                {/* Whose portal this is, set apart as a label, or its skeleton while /portal/me loads; nothing when it failed. */}
                {me ? (
                  <span className='hidden max-w-64 min-w-0 truncate rounded-md bg-tint px-2 py-0.5 text-xs text-muted-foreground sm:block'>
                    {me.company.name}
                  </span>
                ) : !request.error ? (
                  <Skeleton className='hidden h-5 w-24 sm:block' />
                ) : null}
              </div>
              <TooltipProvider>
                <div className='flex shrink-0 items-center gap-2'>
                  <PortalAccountMenu me={me} loading={!me && !request.error} />
                </div>
              </TooltipProvider>
            </LayoutHeader>
            <main className='app-brand-surface relative isolate min-w-0 flex-1'>
              {/* The brand's corner gradient and faint mark behind the page, as the staff's layout has them. */}
              <BrandWatermark className='-z-10' />
              {closed ? (
                <PortalClosed onRetry={reopened} />
              ) : denied ? (
                // A page was refused and the reason is still being read.
                request.loading ? null : (
                  <AccessEnded />
                )
              ) : (
                <Outlet />
              )}
            </main>
          </div>
        </PortalContext.Provider>
      </PageBreadcrumbProvider>
    </RouteTreeProvider>
  );
}

/** The portal's account menu: who is signed in, Account and password, language and Sign out — nothing of the staff shell. */
function PortalAccountMenu({
  me,
  loading,
}: {
  readonly me: PortalMe | undefined;
  readonly loading: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { session } = useAuthentication();
  const signOut = useSignOut();
  const name = me?.contact.name ?? session?.user.name ?? '';
  const email = me?.contact.email ?? session?.user.email ?? '';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('portal.header.accountMenu')}
        className='flex size-10 cursor-pointer items-center justify-center rounded-full border border-border bg-background/60 text-xs font-medium text-muted-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50'
      >
        {/* The staff header's account menu's rule: the name, else the email, whose letters are not a name's. */}
        {getAvatarInitials(name || email || '?', { cjk: Boolean(name) })}
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-auto min-w-40'>
        <div className='px-2 py-1.5'>
          {loading ? (
            <Skeleton className='h-4 w-32' />
          ) : (
            <>
              <p className='truncate text-sm font-medium'>{name}</p>
              {email ? (
                <p className='truncate text-xs text-muted-foreground'>
                  {email}
                </p>
              ) : null}
            </>
          )}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void navigate('/portal/account')}>
          <KeyRoundIcon />
          {t('portal.account.menu')}
        </DropdownMenuItem>
        <LanguageSwitcher />
        <ThemeSettings />
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={signOut.pending} onClick={signOut.run}>
          <LogOut />
          {signOut.pending
            ? t('portal.account.signingOut')
            : t('portal.account.signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Signing out as the staff account menu does: a failure is a toast; once confirmed, nobody is signed in here. */
function useSignOut(): { readonly pending: boolean; readonly run: () => void } {
  const { t } = useTranslation();
  const toaster = useToaster();
  const { client, signedOut } = useAuthentication();
  const pendingRef = useRef(false);
  const resolveError = useAuthenticationErrorResolver();
  const [pending, setPending] = useState(false);
  const run = (): void => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    void (async () => {
      setPending(true);
      try {
        // Better Auth returns API failures as data rather than throwing.
        const result = await client.signOut();
        if (result.error) {
          toaster.show({
            type: 'error',
            title:
              resolveError(result.error)?.message ??
              t('portal.account.signOutFailed'),
          });
          return;
        }
        signedOut();
      } catch (error) {
        toaster.show({
          type: 'error',
          title:
            resolveError(error)?.message ?? t('portal.account.signOutFailed'),
        });
      } finally {
        pendingRef.current = false;
        setPending(false);
      }
    })();
  };
  return { pending, run };
}

/** §3.5: the portal refuses this person (access turned off, company inactive). */
/** The whole portal is off: nothing is lost, and the customer may look again or leave. */
function PortalClosed({
  onRetry,
}: {
  readonly onRetry: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const signOut = useSignOut();
  return (
    <section className='mx-auto flex w-full max-w-md flex-col items-center gap-3 px-4 py-16 text-center'>
      <h1 className='text-xl font-semibold'>{t('portal.closed.title')}</h1>
      <p className='text-sm text-muted-foreground'>
        {t('portal.closed.description')}
      </p>
      <div className='flex gap-2'>
        <Button variant='outline' onClick={onRetry}>
          {t('status.retry')}
        </Button>
        <Button
          variant='ghost'
          disabled={signOut.pending}
          onClick={signOut.run}
        >
          {signOut.pending
            ? t('portal.account.signingOut')
            : t('portal.account.signOut')}
        </Button>
      </div>
    </section>
  );
}

function AccessEnded(): ReactElement {
  const { t } = useTranslation();
  const signOut = useSignOut();
  return (
    <section className='mx-auto flex w-full max-w-md flex-col items-center gap-3 px-4 py-16 text-center'>
      <h1 className='text-xl font-semibold'>{t('portal.denied.title')}</h1>
      <p className='text-sm text-muted-foreground'>
        {t('portal.denied.description')}
      </p>
      <Button disabled={signOut.pending} onClick={signOut.run}>
        {signOut.pending
          ? t('portal.account.signingOut')
          : t('portal.account.signOut')}
      </Button>
    </section>
  );
}
