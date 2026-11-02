import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { LayersIcon, PlusIcon, SearchIcon } from 'lucide-react';
import { type ReactElement, useCallback, useRef, useState } from 'react';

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
 * change the catalog orders it by dragging the cards, except while a search shows part of it. The catalog is small, so
 * the search narrows the loaded cards by name rather than asking the server again.
 */
export default function ServiceCatalogPage(): ReactElement {
  const { t } = useTranslation();
  // Where focus goes once a deleted service's card is gone, and after the search is cleared.
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  // Keep in sync with the item the server registers and its write endpoints check.
  const update = useCan({
    resource: { type: 'settings', id: 'support.services' },
    action: 'update',
  });
  const canUpdate = update.can;

  const { search, text, inputProps, clear } = useUrlSearch();
  const needle = search.toLocaleLowerCase();
  const filtered = needle !== '';
  function clearSearch(): void {
    clear();
    searchRef.current?.focus();
  }

  const { active } = useListLocation();
  const request = useListData<{ data: Service[] }>('services', {
    active,
    keepPreviousData: true,
  });
  const rows = request.data?.data;
  const { reload } = request;
  const error = request.error;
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

  // Not while a new service is being written, its card not part of the order yet, nor while a search shows part of it.
  const { ordered, itemProps } = useCatalogReorder({
    rows: rows ?? [],
    enabled: canUpdate && !creating && !filtered && (rows?.length ?? 0) > 1,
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

  const shown = filtered
    ? ordered.filter((service) =>
        service.name.toLocaleLowerCase().includes(needle),
      )
    : ordered;

  let content: ReactElement;
  if (error) {
    content = <LoadError error={error} onRetry={reload} />;
  } else if (rows === undefined) {
    content = <TableSkeleton />;
  } else if (rows.length === 0 && !creating) {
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
      <div
        ref={listRef}
        tabIndex={-1}
        className='flex flex-col gap-2 outline-none'
      >
        {creating ? (
          <ServiceCard
            canUpdate={canUpdate}
            onDirtyChange={markDirty}
            onChanged={reload}
            onCancelNew={() => setCreating(false)}
          />
        ) : null}
        {shown.length === 0 && !creating ? (
          <div className='flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground'>
            <span>{t('services.empty.noResults')}</span>
            <Button variant='link' size='sm' onClick={clearSearch}>
              {t('support.filters.clear')}
            </Button>
          </div>
        ) : null}
        {shown.map((service, index) => {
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
            {!update.isPending && !canUpdate ? (
              <span className='block'>{t('services.readOnly')}</span>
            ) : null}
          </>
        }
        // The search sits in the title row, before New service, as on the tags page.
        actions={
          rows !== undefined && !error && (rows.length > 0 || filtered) ? (
            <div className='flex flex-wrap items-center justify-end gap-2'>
              {text.trim() !== '' ? (
                <Button variant='ghost' onClick={clearSearch}>
                  {t('support.filters.clear')}
                </Button>
              ) : null}
              {/* White, as the cards are, rather than the page's patterned ground showing through. */}
              <InputGroup className='w-full bg-card sm:w-64'>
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
              {canUpdate ? createButton : null}
            </div>
          ) : null
        }
      />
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
          reload();
        }}
        onUncertain={reload}
        deletedFocusRef={listRef}
      />

      {leaveGuard.dialog}
    </PageContainer>
  );
}
