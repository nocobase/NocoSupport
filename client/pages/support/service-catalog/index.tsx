import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { LayersIcon, PlusIcon, SearchIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#components/ui/input-group';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';
import { useUrlSearch } from '#hooks/use-url-search';

import { useSettingsLeave } from '../../settings/hooks.js';
import { DeleteDialog, type DeleteTarget } from '../delete-dialog.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import type { Service } from '../types.js';
import { ServiceCard } from './service-card.js';
import { useCatalogReorder } from './use-catalog-reorder.js';

/**
 * Route `/settings/services`: the service catalog, opened with the settings item's `read`; changes need `update`.
 * The catalog answers whole, in its own order (sort, then name), and holds a handful of services, so each one is a
 * card that opens in place to its whole form: read and edited here, and a new one is a card at the top. Who may
 * change the catalog orders it by dragging the cards.
 */
export default function ServiceCatalogPage(): ReactElement {
  const { t } = useTranslation();
  const searchRef = useRef<HTMLInputElement>(null);
  // Keep in sync with the item the server registers and its write endpoints check.
  const update = useCan({
    resource: { type: 'settings', id: 'support.services' },
    action: 'update',
  });
  const canUpdate = update.can;

  const { search, text, inputProps, clear } = useUrlSearch({
    resetParams: ['page'],
  });
  const hasFilters = text.trim() !== '';
  function clearFilters(): void {
    clear();
    searchRef.current?.focus();
  }

  const { active } = useListLocation();
  const remote = new URLSearchParams(search ? { q: search } : {});
  const request = useListData<{ data: Service[] }>(
    `services${search ? `?${remote}` : ''}`,
    { active, keepPreviousData: true },
  );
  const rows = request.data?.data;
  const { reload } = request;
  const loading = request.loading && active;
  const error = request.error;
  const rowsFiltered = request.path.includes('?');

  const focusSearchAfterReloadRef = useRef(false);
  useEffect(() => {
    if (loading || !focusSearchAfterReloadRef.current) return;
    focusSearchAfterReloadRef.current = false;
    searchRef.current?.focus();
  }, [loading]);
  // Unsaved edits in any card ask before leaving the page (T3.9): the sidebar, the trail, browser history, reload.
  const [dirtyCards, setDirtyCards] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const markDirty = useCallback((id: string, dirty: boolean) => {
    setDirtyCards((current) => {
      if (current.has(id) === dirty) return current;
      const next = new Set(current);
      if (dirty) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  const leaveGuard = useSettingsLeave(dirtyCards.size > 0, false, undefined, {
    title: t('services.discard.title'),
    description: t('services.discard.description'),
    confirmLabel: t('services.discard.confirm'),
    cancelLabel: t('services.discard.cancel'),
  });
  // The new service's card, open at the top until it is saved or cancelled.
  const [creating, setCreating] = useState(false);

  // Dragging orders the whole catalog, so not while a search shows part of it or a new service is being written.
  const { ordered, itemProps } = useCatalogReorder({
    rows: rows ?? [],
    enabled: canUpdate && !rowsFiltered && !creating && (rows?.length ?? 0) > 1,
    reload,
    replaceData: request.replaceData,
  });

  const [deletion, setDeletion] = useState<{
    readonly open: boolean;
    readonly target: DeleteTarget | null;
  }>({ open: false, target: null });

  const createButton = (
    <Button disabled={creating} onClick={() => setCreating(true)}>
      <PlusIcon data-icon='inline-start' />
      {t('services.new')}
    </Button>
  );

  let content: ReactElement;
  if (error) {
    content = (
      <LoadError
        error={error}
        onRetry={() => {
          reload();
          searchRef.current?.focus();
        }}
      />
    );
  } else if (rows === undefined) {
    content = <TableSkeleton />;
  } else if (rows.length === 0 && !rowsFiltered && !creating) {
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <LayersIcon />
          </EmptyMedia>
          <EmptyTitle>{t('services.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {canUpdate
              ? t('services.empty.description')
              : t('support.noCreatePermission')}
          </EmptyDescription>
        </EmptyHeader>
        {canUpdate ? <EmptyContent>{createButton}</EmptyContent> : null}
      </Empty>
    );
  } else {
    content = (
      <div className='flex flex-col gap-2'>
        {creating ? (
          <ServiceCard
            canUpdate={canUpdate}
            onDirtyChange={markDirty}
            onChanged={reload}
            onCancelNew={() => setCreating(false)}
          />
        ) : null}
        {rows.length === 0 && !creating ? (
          <div className='flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground'>
            <span>{t('services.empty.noResults')}</span>
            <Button variant='link' size='sm' onClick={clearFilters}>
              {t('support.filters.clear')}
            </Button>
          </div>
        ) : null}
        {ordered.map((service, index) => {
          const { wrapper, reorder } = itemProps(service, index);
          return (
            <div key={service.id} {...wrapper}>
              <ServiceCard
                service={service}
                canUpdate={canUpdate}
                onDirtyChange={markDirty}
                onChanged={reload}
                reorder={reorder}
                onDelete={() =>
                  setDeletion({
                    open: true,
                    target: {
                      name: service.name,
                      path: `services/${encodeURIComponent(service.id)}`,
                    },
                  })
                }
              />
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('services.title')}
        description={
          <>
            {t('services.description')}
            {/* One muted line under the description for who may only look (design §2, L1). */}
            {!update.isPending && !canUpdate ? (
              <span className='block'>{t('services.readOnly')}</span>
            ) : null}
          </>
        }
        actions={
          canUpdate &&
          rows !== undefined &&
          !error &&
          (rows.length > 0 || rowsFiltered)
            ? createButton
            : null
        }
      />
      <div className='flex flex-wrap items-center gap-2'>
        <InputGroup className='w-full sm:max-w-xs'>
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            ref={searchRef}
            {...inputProps}
            placeholder={t('services.search.placeholder')}
            aria-label={t('services.search.label')}
          />
        </InputGroup>
        {hasFilters ? (
          <Button variant='ghost' onClick={clearFilters}>
            {t('support.filters.clear')}
          </Button>
        ) : null}
        {loading && rows !== undefined ? (
          <Spinner className='text-muted-foreground' />
        ) : null}
      </div>
      {content}

      <DeleteDialog
        open={deletion.open}
        onOpenChange={(open) =>
          setDeletion((current) => ({ ...current, open }))
        }
        target={deletion.target}
        title={(name) => t('services.delete.title', { name })}
        description={t('services.delete.description')}
        success={(name) => t('services.delete.success', { name })}
        refusals={{
          SERVICE_IN_USE: t('services.delete.inUse'),
          DEFAULT_SERVICE_REQUIRED: t('services.delete.defaultRequired'),
        }}
        onDeleted={() => {
          setDeletion((current) => ({ ...current, open: false }));
          focusSearchAfterReloadRef.current = true;
          reload();
        }}
        onUncertain={reload}
        deletedFocusRef={searchRef}
      />

      {leaveGuard.dialog}
    </PageContainer>
  );
}
