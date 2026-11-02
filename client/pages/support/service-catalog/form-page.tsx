import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useCallback, useEffect, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router';

import { BackButton } from '#components/back-button';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RouteChildPage } from '#components/route-child-page';
import { Button } from '#components/ui/button';

import { useSettingsLeave } from '../../settings/hooks.js';
import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { FormSkeleton } from '../skeletons.js';
import type { ListOutletContext, Service } from '../types.js';
import { ServiceForm } from './service-form.js';

/**
 * Routes `/settings/services/new` and `/settings/services/:serviceId`: a service's form page, covering the catalog
 * (design I-10). Too many fields for a dialog (T3.1), so one Save at the bottom; read-only without `update`.
 */
export default function ServiceFormPage(): ReactElement {
  const { serviceId } = useParams();
  return <ServiceFormContent key={serviceId ?? 'new'} serviceId={serviceId} />;
}

function ServiceFormContent({
  serviceId,
}: {
  readonly serviceId: string | undefined;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const navigate = useNavigate();
  const location = useLocation();
  const { reload: reloadList } = useOutletContext<ListOutletContext>();
  const update = useCan({
    resource: { type: 'settings', id: 'support.services' },
    action: 'update',
  });

  // An edit loads the latest service first, with a skeleton meanwhile (T3.8).
  const [reloadCount, setReloadCount] = useState(0);
  const [result, setResult] = useState<{
    readonly key: number;
    readonly service?: Service;
    readonly error?: unknown;
  }>();
  useEffect(() => {
    if (!serviceId) return;
    const controller = new AbortController();
    const key = reloadCount;
    api
      .request<{ data: Service }>({
        path: `services/${encodeURIComponent(serviceId)}`,
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          if (!controller.signal.aborted) setResult({ key, service: data });
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          setResult({ key, error });
          if (statusOf(error) === 404) reloadList();
        },
      );
    return () => controller.abort();
  }, [api, serviceId, reloadCount, reloadList]);
  const loading = Boolean(serviceId) && result?.key !== reloadCount;
  const error = loading ? undefined : result?.error;
  const service = loading ? undefined : result?.service;
  const [gone, setGone] = useState(false);
  const notFound = gone || statusOf(error) === 404;

  // Back to the catalog with its search as it was; the page writes nothing of its own to the URL.
  const back = { pathname: '..', search: location.search };
  const leave = useCallback(() => {
    void navigate(
      { pathname: '..', search: location.search },
      { relative: 'route', replace: true },
    );
  }, [navigate, location.search]);

  // Unsaved changes ask before every way out (T3.9): Back, Cancel, the shell's trail and sidebar, browser history and
  // reload — the settings forms' leave guard.
  const [dirty, setDirty] = useState(false);
  const leaveGuard = useSettingsLeave(dirty, false, undefined, {
    title: t('services.discard.title'),
    description: t('services.discard.description'),
    confirmLabel: t('services.discard.confirm'),
    cancelLabel: t('services.discard.cancel'),
  });

  const readOnly = !update.can;
  let content: ReactElement;
  if (notFound || error) {
    content = (
      <LoadError
        error={error}
        notFound={notFound}
        onRetry={() => setReloadCount((count) => count + 1)}
        notFoundAction={
          <Button
            variant='outline'
            size='sm'
            nativeButton={false}
            render={<Link replace to={back} relative='route' />}
          >
            {t('navigation.back')}
          </Button>
        }
      />
    );
  } else if (loading || update.isPending) {
    // Wait for the update check too, so an editable form never turns read-only under the user.
    content = <FormSkeleton fields={6} />;
  } else {
    content = (
      <ServiceForm
        service={service}
        readOnly={readOnly}
        onDirtyChange={setDirty}
        onCancel={leave}
        onReload={() => setReloadCount((count) => count + 1)}
        onNotFound={() => {
          setGone(true);
          reloadList();
        }}
        onSaved={() => {
          setDirty(false);
          reloadList();
          leaveGuard.allow();
          leave();
        }}
      />
    );
  }

  return (
    <RouteChildPage>
      <PageContainer>
        {/* A page mainly for a form limits its width (L4, design §3). */}
        <div className='flex max-w-3xl flex-col gap-6'>
          <PageHeader
            // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button").
            back={<BackButton to={back} />}
            title={serviceId ? t('services.editTitle') : t('services.newTitle')}
            description={
              readOnly && !update.isPending ? t('services.readOnly') : undefined
            }
          />
          {content}
        </div>
      </PageContainer>
      {leaveGuard.dialog}
    </RouteChildPage>
  );
}
