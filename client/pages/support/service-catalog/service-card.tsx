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
import { cn } from 'cn';

import { ServiceEnabledBadge } from '../badges.js';
import type { Service } from '../types.js';
import { ServiceForm } from './service-form.js';
import { useServiceFormat } from './use-service-format.js';

const PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;
const KINDS = ['firstResponse', 'nextResponse', 'resolution'] as const;

/**
 * One service of the catalog: a row that opens in place to everything its form holds, shown as values. Who may
 * change the catalog double-clicks a value (or chooses Edit) to turn the card into the form, with that field focused;
 * Save or Cancel turns it back. A new service's card is the form from the start. The catalog is a handful of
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
  const panelRef = useRef<HTMLDivElement>(null);
  // The control to focus once the form is in place: the one standing for the value double-clicked.
  const [focusTarget, setFocusTarget] = useState<string | null>(null);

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

  useEffect(() => {
    if (!editing || !focusTarget) return;
    const control = panelRef.current?.querySelector<HTMLElement>(focusTarget);
    control?.focus();
    if (control instanceof HTMLInputElement && control.type === 'text')
      control.select();
  }, [editing, focusTarget]);

  const byId = (suffix: string) => `#${CSS.escape(`${formId}-${suffix}`)}`;

  function edit(selector: string = byId('name')): void {
    if (!canUpdate) return;
    setFocusTarget(selector);
    setOpen(true);
    setEditing(true);
  }

  function stopEditing(): void {
    setDirty(false);
    if (service) setEditing(false);
    else onCancelNew?.();
  }

  // Double-clicking a value edits it, for who may change the catalog.
  const editsWith = (selector: string) =>
    canUpdate ? () => edit(selector) : undefined;

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className='rounded-lg border bg-card text-card-foreground'
    >
      <div className='flex items-center gap-2 p-2 pr-3'>
        {reorder?.handle}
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
        {service && canUpdate ? (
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
                <DropdownMenuItem onClick={() => edit()}>
                  <PencilIcon />
                  {t('support.actions.edit')}
                </DropdownMenuItem>
              </DropdownMenuGroup>
              {reorder?.up || reorder?.down ? (
                <>
                  <DropdownMenuSeparator />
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
                </>
              ) : null}
              <DropdownMenuSeparator />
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
                  onClick={stopEditing}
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
              {canUpdate ? (
                <p className='text-sm text-muted-foreground'>
                  {t('services.detail.editHint')}
                </p>
              ) : null}
              <dl className='grid gap-x-6 text-sm sm:grid-cols-[auto_1fr]'>
                <Detail
                  label={t('services.fields.name')}
                  onEdit={editsWith(byId('name'))}
                >
                  {service.name}
                </Detail>
                <Detail
                  label={t('services.fields.description')}
                  onEdit={editsWith(byId('description'))}
                >
                  {service.description || '—'}
                </Detail>
                <Detail
                  label={t('services.fields.enabled')}
                  onEdit={editsWith(byId('enabled'))}
                >
                  {service.enabled
                    ? t('services.status.enabled')
                    : t('services.status.disabled')}
                </Detail>
                <Detail
                  label={t('services.default')}
                  onEdit={editsWith(byId('default'))}
                >
                  {service.isDefault
                    ? t('services.detail.yes')
                    : t('services.detail.no')}
                </Detail>
                <Detail
                  label={t('services.fields.hoursMode')}
                  onEdit={editsWith(byId(`hours-${service.hoursMode}`))}
                >
                  {format.hours(service)}
                </Detail>
                <Detail
                  label={t('services.fields.warnPercent')}
                  onEdit={editsWith(byId('warn'))}
                >
                  {t('services.warnValue', { percent: service.warnPercent })}
                </Detail>
              </dl>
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
                        // The form's input for this target carries this name.
                        const label = t('services.fields.targetValue', {
                          priority: t(`services.priority.${priority}`),
                          kind: t(`services.kind.${kind}`),
                        });
                        return (
                          <TableCell
                            key={kind}
                            className={cn(
                              'whitespace-nowrap',
                              canUpdate && 'cursor-text hover:bg-muted/50',
                            )}
                            onDoubleClick={editsWith(
                              `[aria-label="${CSS.escape(label)}"]`,
                            )}
                          >
                            {format.duration(service.targets[priority][kind])}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : null}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** A label and its value; double-clicking the value edits it, for who may. */
function Detail({
  label,
  onEdit,
  children,
}: {
  readonly label: string;
  readonly onEdit?: () => void;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <>
      <dt className='py-1 text-muted-foreground'>{label}</dt>
      <dd
        className={cn(
          'rounded-md py-1 break-words sm:-mx-2 sm:px-2',
          onEdit && 'cursor-text hover:bg-muted/50',
        )}
        onDoubleClick={onEdit}
      >
        {children}
      </dd>
    </>
  );
}
