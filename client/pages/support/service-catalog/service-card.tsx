import { useLocale, useTranslation } from '@nocobase/i18n/client';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronRightIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
} from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Spinner } from '#components/ui/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import { EmptyValue } from '../empty-value.js';

import { ServiceEnabledBadge } from '../badges.js';
import type { Service } from '../types.js';
import { ServiceForm } from './service-form.js';
import { useServiceFormat } from './use-service-format.js';
import { ConfirmAction } from '../../settings/shared.js';

const PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;
const KINDS = ['firstResponse', 'nextResponse', 'resolution'] as const;

/**
 * One service of the catalog: a row that opens in place to everything its form holds, shown as values. Who may
 * change the catalog chooses Edit to turn the card into the form, laid out the same way; Save or Cancel turns it
 * back. A new service's card is the form from the start. The catalog is a handful of
 * services, so each is read and edited here rather than in a drawer.
 */
export function ServiceCard({
  service,
  canUpdate,
  onDirtyChange,
  onChanged,
  onCancelNew,
  onDelete,
  reorder,
}: {
  /** The service as the catalog listed it; omitted for the card of a service being created. */
  readonly service?: Service;
  readonly canUpdate: boolean;
  /** Reports unsaved changes by the card's key (the service id, or `new`), for the page's leave guard; keep it stable. */
  readonly onDirtyChange: (key: string, dirty: boolean) => void;
  /** After a save, a conflict's "load latest" or a service found gone: the catalog reads its services again. */
  readonly onChanged: () => void;
  /** The new service's card is dropped: cancelled, or saved and now listed. */
  readonly onCancelNew?: () => void;
  readonly onDelete?: () => void;
  /** Given while the catalog can be reordered: the drag handle, and the menu's moves for the keyboard. */
  readonly reorder?: {
    readonly handle: ReactNode;
    readonly up?: () => void;
    readonly down?: () => void;
  };
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const format = useServiceFormat();
  const countFormat = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const [open, setOpen] = useState(!service);
  const [editing, setEditing] = useState(!service);
  const [dirty, setDirty] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Cancel with unsaved changes asks first, in the words the page asks in when it is left.
  const [discarding, setDiscarding] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const cardKey = service?.id ?? 'new';
  const formId = `service-form-${cardKey}`;
  useEffect(
    () => onDirtyChange(cardKey, editing && dirty),
    [cardKey, dirty, editing, onDirtyChange],
  );
  // A card that goes (cancelled, deleted, filtered out) leaves nothing unsaved behind.
  useEffect(
    () => () => onDirtyChange(cardKey, false),
    [cardKey, onDirtyChange],
  );

  // Editing starts at the name, the form's first field.
  const [focusName, setFocusName] = useState(false);
  useEffect(() => {
    if (!editing || !focusName) return;
    panelRef.current
      ?.querySelector<HTMLElement>(`#${CSS.escape(`${formId}-name`)}`)
      ?.focus();
  }, [editing, focusName, formId]);

  function edit(): void {
    setFocusName(true);
    setEditing(true);
  }

  function stopEditing(): void {
    setDiscarding(false);
    setDirty(false);
    if (service) setEditing(false);
    else onCancelNew?.();
  }

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className='rounded-lg border bg-card text-card-foreground'
    >
      {/* The handle sits close by the chevron, the two reading as the row's start; the rest keep the row's gap. */}
      <div className='flex items-center gap-2 p-2 pr-3'>
        {reorder?.handle}
        <CollapsibleTrigger
          render={
            <Button
              variant='ghost'
              // The row keeps the card's white, open or under the pointer: the chevron shows it is open, and
              // darkens under the pointer.
              className='group min-w-0 flex-1 justify-start gap-2 pr-2 pl-0.5 text-left [&:not(:first-child)]:-ml-2 hover:bg-transparent aria-expanded:bg-transparent'
            />
          }
        >
          <ChevronRightIcon className='shrink-0 text-muted-foreground transition-[color,transform] group-hover:text-foreground group-data-[panel-open]:rotate-90' />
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
        {service && canUpdate ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant='ghost'
                  size='icon-sm'
                  className='-mr-1.5'
                  aria-label={t('support.actions.more', { name: service.name })}
                />
              }
            >
              <MoreHorizontalIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-auto min-w-40'>
              {reorder?.up || reorder?.down ? (
                <>
                  <DropdownMenuGroup>
                    {reorder.up ? (
                      <DropdownMenuItem onClick={reorder.up}>
                        <ArrowUpIcon />
                        {t('services.reorder.moveUp')}
                      </DropdownMenuItem>
                    ) : null}
                    {reorder.down ? (
                      <DropdownMenuItem onClick={reorder.down}>
                        <ArrowDownIcon />
                        {t('services.reorder.moveDown')}
                      </DropdownMenuItem>
                    ) : null}
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                </>
              ) : null}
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
      {/* Kept mounted while closed, so closing a card in the middle of an edit keeps the changes. */}
      <CollapsibleContent keepMounted className='border-t px-4 py-4'>
        <div ref={panelRef}>
          {editing ? (
            <>
              <ServiceForm
                formId={formId}
                service={service}
                readOnly={false}
                onDirtyChange={setDirty}
                onSubmittingChange={setSubmitting}
                onReload={onChanged}
                onNotFound={onChanged}
                onSaved={() => {
                  onChanged();
                  stopEditing();
                }}
              />
              <div className='mt-6 flex justify-end gap-2'>
                <Button
                  type='button'
                  variant='outline'
                  disabled={submitting}
                  onClick={() => (dirty ? setDiscarding(true) : stopEditing())}
                >
                  {t('actions.cancel')}
                </Button>
                <Button type='submit' form={formId} disabled={submitting}>
                  {submitting ? <Spinner data-icon='inline-start' /> : null}
                  {submitting ? t('actions.saving') : t('actions.save')}
                </Button>
              </div>
            </>
          ) : service ? (
            <div className='flex flex-col gap-4'>
              <dl className='grid gap-x-6 text-sm sm:grid-cols-[auto_1fr]'>
                <Detail label={t('services.fields.name')}>
                  {service.name}
                </Detail>
                <Detail label={t('services.fields.description')}>
                  {service.description || <EmptyValue />}
                </Detail>
                <Detail label={t('services.fields.enabled')}>
                  {service.enabled
                    ? t('services.status.enabled')
                    : t('services.status.disabled')}
                </Detail>
                <Detail label={t('services.default')}>
                  {service.isDefault
                    ? t('services.detail.yes')
                    : t('services.detail.no')}
                </Detail>
                <Detail label={t('services.fields.hoursMode')}>
                  {format.hours(service)}
                </Detail>
              </dl>
              {/* Framed as the settings lists' tables are, such as the tags list. */}
              <div className='overflow-hidden rounded-lg border'>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('services.fields.priority')}</TableHead>
                      {KINDS.map((kind) => (
                        <TableHead key={kind}>
                          {t(`services.kind.${kind}`)}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {PRIORITIES.map((priority) => (
                      <TableRow key={priority}>
                        <TableCell>
                          {t(`services.priority.${priority}`)}
                        </TableCell>
                        {KINDS.map((kind) => {
                          return (
                            <TableCell key={kind} className='whitespace-nowrap'>
                              {format.duration(service.targets[priority][kind])}
                              {service.warnBefore[priority][kind] ===
                              null ? null : (
                                <span className='block text-xs text-muted-foreground'>
                                  {t('services.warnBeforeValue', {
                                    duration: format.duration(
                                      service.warnBefore[priority][kind],
                                    ),
                                  })}
                                </span>
                              )}
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {canUpdate ? (
                // Where Cancel and Save are while editing, so the buttons do not move.
                <div className='flex justify-end'>
                  <Button type='button' variant='outline' onClick={edit}>
                    <PencilIcon data-icon='inline-start' />
                    {t('support.actions.edit')}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </CollapsibleContent>
      {discarding ? (
        <ConfirmAction
          open
          title={t('services.discard.title')}
          description={t('services.discard.description')}
          confirmLabel={t('services.discard.confirm')}
          cancelLabel={t('services.discard.cancel')}
          busy={false}
          onCancel={() => setDiscarding(false)}
          onConfirm={stopEditing}
        />
      ) : null}
    </Collapsible>
  );
}

/** A label and its value, as the form puts the label beside its field. */
function Detail({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <>
      <dt className='py-1 text-muted-foreground'>{label}</dt>
      <dd className='py-1 break-words'>{children}</dd>
    </>
  );
}
