import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router';

import { RouteDrawer } from '#components/route-drawer';
import { Button } from '#components/ui/button';

import { CompanyCard } from '../companies/detail/company-card.js';
import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { DetailSkeleton } from '../skeletons.js';
import type {
  Company,
  CompanyDetail,
  ContactsOutletContext,
} from '../types.js';

/**
 * Route `companies/:companyId` under the contacts list: a contact's company in a drawer over the list, its details
 * edited in place as on its own page, and the way to that page (its contacts, tickets and tasks) at the bottom.
 */
export default function ContactCompanyDrawerPage(): ReactElement {
  const { companyId = '' } = useParams();
  return <CompanyDrawer key={companyId} companyId={companyId} />;
}

function CompanyDrawer({
  companyId,
}: {
  readonly companyId: string;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { reload: reloadList } = useOutletContext<ContactsOutletContext>();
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
          if (!controller.signal.aborted) setResult({ key, error });
        },
      );
    return () => controller.abort();
  }, [api, companyId, reloadCount]);
  const loading = result?.key !== requestKey;
  const error = loading ? undefined : result?.error;
  const [saved, setSaved] = useState<Company>();
  const [gone, setGone] = useState(false);
  const notFound = gone || statusOf(error) === 404;
  const loaded = result?.company;
  const company: CompanyDetail | undefined =
    notFound || !loaded
      ? undefined
      : saved && saved.version >= loaded.version
        ? { ...loaded, ...saved }
        : loaded;
  // The list behind shows the company's name, which an edit here may change.
  const onSaved = useCallback(
    (record: Company) => {
      setSaved(record);
      reloadList();
    },
    [reloadList],
  );
  const onNotFound = useCallback(() => setGone(true), []);

  const companyPath = `/companies/${encodeURIComponent(companyId)}`;
  return (
    <RouteDrawer
      title={company?.name ?? t('companies.detail.title')}
      footer={
        company ? (
          <Button
            variant='outline'
            nativeButton={false}
            render={<Link to={companyPath} />}
          >
            {t('contacts.companyDrawer.openPage')}
          </Button>
        ) : undefined
      }
    >
      {notFound || error ? (
        <LoadError
          error={error}
          notFound={notFound}
          onRetry={() => setReloadCount((count) => count + 1)}
        />
      ) : company ? (
        <CompanyCard
          company={company}
          onSaved={onSaved}
          onNotFound={onNotFound}
          contactsTo={`${companyPath}/contacts`}
        />
      ) : (
        <DetailSkeleton rows={8} />
      )}
    </RouteDrawer>
  );
}
