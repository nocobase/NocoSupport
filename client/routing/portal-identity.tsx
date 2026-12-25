import { useApiClient } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type PropsWithChildren,
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router';

import { Loading } from '#components/loading';
import { Button } from '#components/ui/button';

import { isEmbeddedPublicPage } from './embedding.js';
import {
  PORTAL_HOME,
  PortalIdentityContext,
  type PortalIdentityState,
  usePortalIdentity,
} from './portal-identity-context.js';

/**
 * Asks `GET /portal/session` once per signed-in person (portal design §3.1). Application addition to the template's
 * router: the template has one signed-in shell; the portal gives customers their own. No session: not a customer.
 */
export function PortalIdentityProvider({
  children,
}: PropsWithChildren): ReactElement {
  const api = useApiClient();
  const { session } = useAuthentication();
  const userId = session?.user.id ?? null;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    readonly key: string;
    readonly portal?: boolean;
    readonly failed?: boolean;
  }>();
  const key = `${userId}:${attempt}`;
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const requestKey = `${userId}:${attempt}`;
    api
      .request<{ data: { portal: boolean } }>({
        path: 'portal/session',
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          if (!controller.signal.aborted)
            setResult({ key: requestKey, portal: data.portal });
        },
        () => {
          if (!controller.signal.aborted)
            setResult({ key: requestKey, failed: true });
        },
      );
    return () => controller.abort();
  }, [api, userId, attempt]);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  const state = useMemo<PortalIdentityState>(() => {
    if (!userId) return { status: 'staff' };
    if (result?.key !== key) return { status: 'loading' };
    if (result.failed) return { status: 'failed', retry };
    return { status: result.portal ? 'portal' : 'staff' };
  }, [userId, result, key, retry]);
  return (
    <PortalIdentityContext.Provider value={state}>
      {children}
    </PortalIdentityContext.Provider>
  );
}

function Waiting(): ReactElement | null {
  const { t } = useTranslation();
  const identity = usePortalIdentity();
  if (identity.status === 'loading')
    return <Loading className='min-h-svh' label={t('auth.preparingSession')} />;
  if (identity.status === 'failed')
    return <IdentityFailed retry={identity.retry} />;
  return null;
}

/**
 * `GET /portal/session` failed: retry, or sign out (portal design §5). Its own copy rather than the template's
 * session-preparation screen, whose wording is about the realtime connection.
 */
function IdentityFailed({
  retry,
}: {
  readonly retry: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const { client, signedOut } = useAuthentication();
  const pendingRef = useRef(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const signOut = (): void => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    void (async () => {
      setSigningOut(true);
      setSignOutFailed(false);
      try {
        // Better Auth returns API failures as data rather than throwing.
        const result = await client.signOut();
        if (result.error) {
          setSignOutFailed(true);
          return;
        }
        // Confirmed: nobody is signed in here any more, even if reading the session again would fail.
        signedOut();
      } catch {
        setSignOutFailed(true);
      } finally {
        pendingRef.current = false;
        setSigningOut(false);
      }
    })();
  };
  return (
    <section className='grid min-h-svh place-items-center px-4'>
      <div className='flex w-full max-w-lg flex-col items-center gap-4 text-center'>
        <h1 className='text-xl font-semibold'>{t('auth.identityFailed')}</h1>
        <p className='text-sm text-muted-foreground'>
          {t('auth.identityFailedDescription')}
        </p>
        {signOutFailed ? (
          <p role='alert' className='text-sm text-destructive'>
            {t('account.signOutFailed')}
          </p>
        ) : null}
        <div className='flex flex-wrap justify-center gap-3'>
          <Button disabled={signingOut} onClick={retry}>
            {t('auth.retry')}
          </Button>
          <Button variant='outline' disabled={signingOut} onClick={signOut}>
            {t(signingOut ? 'account.signingOut' : 'account.signOut')}
          </Button>
        </div>
      </div>
    </section>
  );
}

/**
 * The staff shell and every non-portal route (the optional `/device` included): a customer is sent to the portal
 * before anything of the staff shell mounts. Presentation only; staff endpoints refuse customers on the server. The web
 * form embedded in another site's page is the exception: it stays the form for anyone, as the portal is not for
 * another site's frame (`isEmbeddedPublicPage`); opened directly, a customer still goes to the portal.
 */
export function StaffOnly(): ReactElement {
  const identity = usePortalIdentity();
  const { pathname } = useLocation();
  if (isEmbeddedPublicPage(pathname)) return <Outlet />;
  if (identity.status === 'loading' || identity.status === 'failed')
    return <Waiting />;
  if (identity.status === 'portal')
    return <Navigate replace to={PORTAL_HOME} />;
  return <Outlet />;
}

/** The portal shell: staff are told the page is for customers, with a way home. */
export function PortalOnly(): ReactElement {
  const { t } = useTranslation();
  const identity = usePortalIdentity();
  if (identity.status === 'loading' || identity.status === 'failed')
    return <Waiting />;
  if (identity.status === 'staff')
    return (
      <section className='grid min-h-svh place-items-center px-4'>
        <div className='flex w-full max-w-md flex-col items-center gap-3 text-center'>
          <h1 className='text-xl font-semibold'>
            {t('portal.staffOnly.title')}
          </h1>
          <p className='text-sm text-muted-foreground'>
            {t('portal.staffOnly.description')}
          </p>
          <Button nativeButton={false} render={<Link to='/' />}>
            {t('portal.staffOnly.home')}
          </Button>
        </div>
      </section>
    );
  return <Outlet />;
}
