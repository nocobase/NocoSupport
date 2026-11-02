import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { ChevronRightIcon, MoreHorizontalIcon, Trash2Icon } from 'lucide-react';
import { type ReactElement, useEffect, useMemo, useState } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#components/ui/collapsible';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Spinner } from '#components/ui/spinner';

import { ServiceEnabledBadge } from '../badges.js';
import type { Service } from '../types.js';
import { ServiceForm } from './service-form.js';
import { useServiceFormat } from './use-service-format.js';

/**
 * One service of the catalog: a row that opens in place to its whole form, editable for who may change the catalog
 * and read-only otherwise. The catalog is a handful of services, so each is read and edited here rather than in a
 * drawer. The form stays mounted while the card is closed, so closing it keeps unsaved changes.
 */
export function ServiceCard({
  service,
  canUpdate,
  defaultOpen = false,
  onDirtyChange,
  onChanged,
  onCancelNew,
  onDelete,
}: {
  /** The service as the catalog listed it; omitted for the card of a service being created. */
  readonly service?: Service;
  readonly canUpdate: boolean;
  readonly defaultOpen?: boolean;
  /** Reports unsaved changes by the card's key (the service id, or `new`), for the page's leave guard; keep it stable. */
  readonly onDirtyChange: (key: string, dirty: boolean) => void;
  /** After a save, a conflict's "load latest" or a service found gone: the catalog reads its services again. */
  readonly onChanged: () => void;
  /** The new service's card is dropped: cancelled, or saved and now listed. */
  readonly onCancelNew?: () => void;
  readonly onDelete?: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const format = useServiceFormat();
  const countFormat = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const [dirty, setDirty] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Cancel discards edits by mounting the form again from the listed service.
  const [resetCount, setResetCount] = useState(0);
  const cardKey = service?.id ?? 'new';
  useEffect(
    () => onDirtyChange(cardKey, dirty),
    [cardKey, dirty, onDirtyChange],
  );
  // A card that goes (cancelled, deleted, filtered out) leaves nothing unsaved behind.
  useEffect(
    () => () => onDirtyChange(cardKey, false),
    [cardKey, onDirtyChange],
  );

  const formId = `service-form-${cardKey}`;
  const editable = canUpdate;

  return (
    <Collapsible
      defaultOpen={defaultOpen}
      className='rounded-lg border bg-card text-card-foreground'
    >
      <div className='flex items-center gap-2 p-2 pr-3'>
        <CollapsibleTrigger
          render={
            <Button
              variant='ghost'
              className='group min-w-0 flex-1 justify-start gap-2 px-2 text-left'
            />
          }
        >
          <ChevronRightIcon className='shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-90' />
          {service ? (
            <span className='flex min-w-0 items-center gap-2'>
              <span className='truncate font-medium'>{service.name}</span>
              {service.isDefault ? (
                <StatusBadge tone='info' size='sm'>
                  {t('services.default')}
                </StatusBadge>
              ) : null}
              {/* `count` picks the plural form; `formatted` is the number in the reader's locale. */}
              <span className='truncate text-sm font-normal text-muted-foreground'>
                {format.hours(service)}
                {' · '}
                {t('services.companies', {
                  count: service.companyCount,
                  formatted: countFormat.format(service.companyCount),
                })}
              </span>
            </span>
          ) : (
            <span className='truncate font-medium'>
              {t('services.newTitle')}
            </span>
          )}
        </CollapsibleTrigger>
        {service ? <ServiceEnabledBadge enabled={service.enabled} /> : null}
        {service && canUpdate && onDelete ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant='ghost'
                  size='icon-sm'
                  aria-label={t('support.actions.more', { name: service.name })}
                />
              }
            >
              <MoreHorizontalIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-auto min-w-40'>
              <DropdownMenuGroup>
                <DropdownMenuItem variant='destructive' onClick={onDelete}>
                  <Trash2Icon />
                  {t('support.actions.delete')}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      <CollapsibleContent keepMounted className='border-t px-4 py-4'>
        <ServiceForm
          // A new version from the catalog (a save, someone else's change) starts the form again from it.
          key={`${service?.version ?? 'new'}:${resetCount}`}
          formId={formId}
          service={service}
          readOnly={!editable}
          onDirtyChange={setDirty}
          onSubmittingChange={setSubmitting}
          onReload={onChanged}
          onNotFound={onChanged}
          onSaved={() => {
            setDirty(false);
            onChanged();
            if (!service) onCancelNew?.();
          }}
        />
        {editable ? (
          <div className='mt-6 flex justify-end gap-2'>
            <Button
              type='button'
              variant='outline'
              disabled={submitting || (service !== undefined && !dirty)}
              onClick={() => {
                if (!service) {
                  onCancelNew?.();
                  return;
                }
                setDirty(false);
                setResetCount((count) => count + 1);
              }}
            >
              {t('actions.cancel')}
            </Button>
            <Button
              type='submit'
              form={formId}
              disabled={submitting || (service !== undefined && !dirty)}
            >
              {submitting ? <Spinner data-icon='inline-start' /> : null}
              {submitting ? t('actions.saving') : t('actions.save')}
            </Button>
          </div>
        ) : null}
      </CollapsibleContent>
    </Collapsible>
  );
}
