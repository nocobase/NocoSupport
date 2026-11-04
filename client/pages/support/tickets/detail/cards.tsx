import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import type { LifecycleClient } from '@nocobase/lifecycle/react';
import { InfoIcon } from 'lucide-react';
import { type ReactElement, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';

import {
  PeopleAvatars,
  PropertyCard,
  PropertyMultiSelect,
  PropertyRow,
  PropertySelect,
} from '#components/property-fields';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Badge } from '#components/ui/badge';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';

import { PriorityBadge, ServiceTermBadge, TagDot } from '../../badges.js';
import { RowError, RowLabel } from '../../inline-fields.js';
import { useServiceFormat } from '../../service-catalog/use-service-format.js';
import type { Named } from '../../types.js';
import { useAssigneeOptions } from '../../use-assignee-options.js';
import { useInlineSave } from '../../use-inline-save.js';
import { usePropertyLabels } from '../../use-property-labels.js';
import { PRIORITIES } from '../../values.js';
import { useTicketFormat } from '../format.js';
import {
  SLA_KINDS,
  type TicketDetail,
  type TicketOptions,
  type TicketService,
} from '../types.js';
import { type LiveTimer, secondsClock, useLiveSla } from './live-sla.js';
import { TicketSlaBadge } from './sla-badge.js';
import { TicketStatusField } from './status-field.js';

const ID = 'ticket-card';

interface CardProps {
  readonly ticket: TicketDetail;
  /** The ticket a save answered (or the latest one after a conflict). */
  readonly onSaved: (ticket: TicketDetail) => void;
  readonly onNotFound: () => void;
}

/** Turns a ticket save's field error into the words under the value (design I-7). */
function useFieldMessage(): (
  field: string,
  reason: string | undefined,
) => string {
  const { t } = useTranslation();
  return useCallback(
    (field, reason) => {
      if (reason === 'OWNER_INVALID' || field === 'ownerId')
        return t('support.ownerInvalid');
      if (reason === 'TAG_INVALID' || field === 'tagIds')
        return t('tickets.form.tagInvalid');
      if (reason === 'PARTICIPANT_INVALID' || field === 'participantIds')
        return t('tickets.form.participantInvalid');
      if (reason === 'SERVICE_INVALID' || field === 'serviceId')
        return t('tickets.form.serviceInvalid');
      return t('support.saveError.failed');
    },
    [t],
  );
}

/** The people participants and owners are chosen among, with those already on the ticket kept among them. */
function usePeopleOptions(
  enabled: boolean,
  current: readonly Named[],
): { value: string; label: string }[] {
  const base = useAssigneeOptions(enabled, current[0] ?? null);
  const options = [...base];
  for (const person of current)
    if (!options.some((option) => option.value === person.id))
      options.push({ value: person.id, label: person.name });
  return options;
}

/** The ticket's particulars: status, priority, tags, owner and participants, edited in place (design §3.4). */
export function PropertiesCard({
  ticket,
  onSaved,
  onNotFound,
  onChanged,
  client,
  options,
  optionsError,
  onRetryOptions,
}: CardProps & {
  readonly onChanged: () => void;
  readonly client: LifecycleClient;
  readonly options: TicketOptions | undefined;
  readonly optionsError: boolean;
  readonly onRetryOptions: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const labels = usePropertyLabels();
  const fieldMessage = useFieldMessage();
  const { saving, errors, denied, save } = useInlineSave<TicketDetail>({
    path: `tickets/${encodeURIComponent(ticket.id)}`,
    record: ticket,
    onSaved,
    onNotFound,
    fieldMessage,
  });
  const handle = ticket.can.handle && !denied;
  const assign = ticket.can.assign && !denied;
  const ownerOptions = useAssigneeOptions(assign, ticket.owner);
  const people = usePeopleOptions(handle, ticket.participants);
  const tagOptions = [
    ...(options?.tags ?? []).map((tag) => ({
      value: tag.id,
      label: tag.name,
      render: (
        <span className='inline-flex items-center gap-1'>
          <TagDot color={tag.color} />
          {tag.name}
        </span>
      ),
    })),
    // A tag the ticket has that is no longer offered still reads as its name.
    ...ticket.tags
      .filter((tag) => !options?.tags.some((option) => option.id === tag.id))
      .map((tag) => ({
        value: tag.id,
        label: tag.name,
        disabled: true,
        render: (
          <span className='inline-flex items-center gap-1'>
            <TagDot color={tag.color} />
            {tag.name}
          </span>
        ),
      })),
  ];
  const optionsLoading = options === undefined && !optionsError;

  return (
    <PropertyCard
      title={t('tickets.cards.properties')}
      variant='inline'
      framed={false}
      labels={labels}
    >
      <PropertyRow
        htmlFor='ticket-status'
        label={
          <RowLabel saving={optionsLoading}>
            {t('tickets.fields.status')}
          </RowLabel>
        }
      >
        <TicketStatusField
          ticket={ticket}
          options={options}
          optionsError={optionsError}
          onRetryOptions={onRetryOptions}
          editable={handle}
          client={client}
          onChanged={onChanged}
        />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-priority`}
        label={
          <RowLabel saving={saving === 'priority'}>
            {t('tickets.fields.priority')}
          </RowLabel>
        }
      >
        <PropertySelect
          id={`${ID}-priority`}
          aria-label={t('tickets.fields.priority')}
          options={PRIORITIES.map((value) => ({
            value,
            label: t(`services.priority.${value}`),
          }))}
          value={ticket.priority}
          disabled={!handle}
          renderValue={(value) => (
            <PriorityBadge
              priority={value as TicketDetail['priority']}
              size='sm'
            />
          )}
          onChange={(value) => {
            if (value) void save('priority', value);
          }}
        />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-tags`}
        label={
          <RowLabel saving={saving === 'tagIds' || optionsLoading}>
            {t('tickets.fields.tags')}
          </RowLabel>
        }
      >
        <PropertyMultiSelect
          id={`${ID}-tags`}
          aria-label={t('tickets.fields.tags')}
          labels={labels}
          options={tagOptions}
          value={ticket.tags.map((tag) => tag.id)}
          disabled={!handle || !options}
          onChange={(value) => void save('tagIds', value)}
        />
        <RowError message={errors.tagIds} />
        {optionsError ? (
          <div className='flex flex-wrap items-center gap-2'>
            <RowError message={t('tickets.options.failed')} />
            <Button variant='outline' size='sm' onClick={onRetryOptions}>
              {t('status.retry')}
            </Button>
          </div>
        ) : null}
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-owner`}
        label={
          <RowLabel saving={saving === 'ownerId'}>
            {t('tickets.fields.owner')}
          </RowLabel>
        }
      >
        <PropertySelect
          id={`${ID}-owner`}
          aria-label={t('tickets.fields.owner')}
          options={ownerOptions}
          noneLabel={t('tickets.unassigned')}
          value={ticket.ownerId}
          disabled={!assign}
          onChange={(value) => void save('ownerId', value)}
        />
        <RowError message={errors.ownerId} />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-participants`}
        label={
          <RowLabel saving={saving === 'participantIds'}>
            {t('tickets.fields.participants')}
          </RowLabel>
        }
      >
        {handle ? (
          <PropertyMultiSelect
            id={`${ID}-participants`}
            aria-label={t('tickets.fields.participants')}
            labels={labels}
            options={people}
            value={ticket.participants.map((person) => person.id)}
            onChange={(value) => void save('participantIds', value)}
          />
        ) : ticket.participants.length ? (
          <div
            id={`${ID}-participants`}
            className='flex items-center gap-2 py-1'
          >
            <PeopleAvatars
              people={ticket.participants}
              label={t('tickets.participantsCount', {
                count: ticket.participants.length,
              })}
            />
            <span className='text-sm text-muted-foreground'>
              {t('tickets.participantsCount', {
                count: ticket.participants.length,
              })}
            </span>
          </div>
        ) : (
          <span
            id={`${ID}-participants`}
            className='block py-1 text-muted-foreground'
          >
            —
          </span>
        )}
        <RowError message={errors.participantIds} />
      </PropertyRow>
      <PropertyRow label={t('tickets.fields.source')}>
        <span className='block py-1'>
          {t(`tickets.source.${ticket.source}`)}
        </span>
      </PropertyRow>
      {/* What the customer said submitting it in the portal, not sure included; other tickets were not asked. */}
      {ticket.source === 'portal' ? (
        <PropertyRow label={t('tickets.fields.impact')}>
          <span className='block py-1'>
            {ticket.impact
              ? t(`tickets.impact.${ticket.impact}`)
              : t('portal.new.impactNone')}
          </span>
        </PropertyRow>
      ) : null}
      <PropertyRow label={t('tickets.fields.createdAt')}>
        <span className='block py-1'>{format.dateTime(ticket.createdAt)}</span>
      </PropertyRow>
      {ticket.pausedUntil ? (
        <PropertyRow label={t('tickets.fields.pausedUntil')}>
          <span className='block py-1'>
            {format.dateTime(ticket.pausedUntil)}
          </span>
        </PropertyRow>
      ) : null}
    </PropertyCard>
  );
}

type ServiceOption = TicketService;

/** The customer and the service the ticket's SLA follows, with the choose and expired prompts (design §3.4). */
export function CustomerCard({
  ticket,
  onSaved,
  onNotFound,
  drawers = false,
}: CardProps & {
  /** The company's and the contact's names open them in drawers over the ticket, for who may view them. */
  readonly drawers?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const companiesView = useCan({
    resource: { type: 'composite', id: 'support.companies' },
    action: 'view',
  });
  const contactsView = useCan({
    resource: { type: 'composite', id: 'support.contacts' },
    action: 'view',
  });
  const api = useApiClient();
  const format = useTicketFormat();
  const labels = usePropertyLabels();
  const fieldMessage = useFieldMessage();
  const { saving, errors, denied, save } = useInlineSave<TicketDetail>({
    path: `tickets/${encodeURIComponent(ticket.id)}`,
    record: ticket,
    onSaved,
    onNotFound,
    fieldMessage,
  });
  const handle = ticket.can.handle && !denied;

  // The services this ticket can use: the company's active ones and the default (loaded while it may be changed).
  const [reloadCount, setReloadCount] = useState(0);
  const [services, setServices] = useState<{
    readonly items?: ServiceOption[];
    readonly error?: boolean;
  }>({});
  useEffect(() => {
    if (!handle) return;
    const controller = new AbortController();
    api
      .request<{ data: ServiceOption[] }>({
        path: `tickets/${encodeURIComponent(ticket.id)}/serviceOptions`,
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          if (!controller.signal.aborted) setServices({ items: data });
        },
        () => {
          if (!controller.signal.aborted) setServices({ error: true });
        },
      );
    return () => controller.abort();
  }, [api, handle, ticket.id, reloadCount]);

  const serviceLabel = (service: Pick<TicketService, 'name' | 'endDate'>) =>
    service.endDate
      ? t('tickets.customer.serviceOption', {
          name: service.name,
          date: format.date(service.endDate),
        })
      : service.name;
  // The server lists the default service again when the company also holds it under a term; the ticket stores the
  // service id, so the two are one choice and the first (with its term's end date) is kept.
  const serviceOptions = (services.items ?? [])
    .filter(
      (service, index, all) =>
        all.findIndex((other) => other.id === service.id) === index,
    )
    .map((service) => ({
      value: service.id,
      label: serviceLabel(service),
    }));
  if (
    ticket.service &&
    !serviceOptions.some((option) => option.value === ticket.service?.id)
  )
    serviceOptions.unshift({
      value: ticket.service.id,
      label: serviceLabel(ticket.service),
    });
  const service = ticket.service;
  // The Service row chooses which of the company's services this ticket follows, so it offers a change only when there
  // is one to make: the company holds several, it holds one the ticket is not on, or the ticket is waiting for a choice.
  // The catalog default it may also list is only a fallback, and does not count.
  const held = (services.items ?? []).filter(
    (option) => option.companyServiceId !== null,
  );
  const heldIds = new Set(held.map((option) => option.id));
  const serviceChangeable =
    ticket.serviceNeedsChoice ||
    heldIds.size > 1 ||
    (heldIds.size === 1 && !heldIds.has(service?.id ?? ''));

  return (
    <PropertyCard
      title={t('tickets.cards.customer')}
      variant='inline'
      framed={false}
      labels={labels}
    >
      <PropertyRow label={t('tickets.customer.companyFullName')}>
        <span className='block py-1 break-words'>
          {ticket.company && drawers && companiesView.can ? (
            <Link
              to={`companies/${encodeURIComponent(ticket.company.id)}`}
              className='underline-offset-4 hover:underline'
            >
              {ticket.company.name}
            </Link>
          ) : (
            (ticket.company?.name ?? '—')
          )}
        </span>
      </PropertyRow>
      {ticket.company?.shortName ? (
        <PropertyRow label={t('companies.fields.shortName')}>
          <span className='block py-1 break-words'>
            {ticket.company.shortName}
          </span>
        </PropertyRow>
      ) : null}
      <PropertyRow label={t('tickets.fields.contact')}>
        <span className='flex flex-wrap items-center gap-1.5 py-1 break-words'>
          {ticket.contact && drawers && contactsView.can ? (
            <Link
              to={`contacts/${encodeURIComponent(ticket.contact.id)}`}
              className='underline-offset-4 hover:underline'
            >
              {ticket.contact.name}
            </Link>
          ) : (
            (ticket.contact?.name ?? '—')
          )}
          {ticket.contact && !ticket.contact.employed ? (
            <Badge variant='secondary' data-size='sm'>
              {t('tickets.customer.left')}
            </Badge>
          ) : null}
        </span>
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-service`}
        label={
          <RowLabel saving={saving === 'serviceId'}>
            {t('tickets.fields.service')}
          </RowLabel>
        }
      >
        <PropertySelect
          id={`${ID}-service`}
          aria-label={t('tickets.fields.service')}
          options={serviceOptions}
          value={service?.id ?? null}
          disabled={
            !handle || services.items === undefined || !serviceChangeable
          }
          renderValue={() =>
            service ? (
              <span className='flex min-w-0 flex-wrap items-center gap-1.5'>
                <span className='truncate'>{service.name}</span>
                {service.termStatus ? (
                  <ServiceTermBadge status={service.termStatus} />
                ) : null}
              </span>
            ) : (
              <span className='text-muted-foreground'>—</span>
            )
          }
          onChange={(value) => {
            if (value) void save('serviceId', value);
          }}
        />
        {service?.endDate ? (
          <p className='text-xs text-muted-foreground'>
            {t('tickets.customer.expiresOn', {
              date: format.date(service.endDate),
            })}
          </p>
        ) : null}
        {service?.isDefault ? (
          <p className='text-xs text-muted-foreground'>
            {t('tickets.customer.defaultService')}
          </p>
        ) : null}
        {services.error ? (
          <div className='flex flex-wrap items-center gap-2'>
            <RowError message={t('tickets.options.failed')} />
            <Button
              variant='outline'
              size='sm'
              onClick={() => setReloadCount((count) => count + 1)}
            >
              {t('status.retry')}
            </Button>
          </div>
        ) : null}
        <RowError message={errors.serviceId} />
      </PropertyRow>
      {ticket.serviceNeedsChoice && handle ? (
        <Alert>
          <InfoIcon />
          <AlertDescription className='flex flex-col gap-2'>
            <span>{t('tickets.customer.needsChoice')}</span>
            {/* Opens the Service row's own editor, the one place a service is chosen (design §3.4). */}
            <Button
              variant='outline'
              size='sm'
              className='w-fit'
              disabled={services.items === undefined}
              onClick={() =>
                document
                  .getElementById(`${ID}-service`)
                  ?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
              }
            >
              {services.items === undefined ? (
                <Spinner data-icon='inline-start' />
              ) : null}
              {t('tickets.customer.chooseService')}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {service?.termStatus === 'expired' && service.endDate ? (
        <Alert variant='destructive'>
          <AlertDescription>
            {t('tickets.customer.expired', {
              date: format.date(service.endDate),
            })}
          </AlertDescription>
        </Alert>
      ) : null}
    </PropertyCard>
  );
}

/** The three SLA timers in business time, with the paused total and the service's hours (design §3.4). */
export function SlaCard({
  ticket,
}: {
  readonly ticket: TicketDetail;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const serviceFormat = useServiceFormat();
  const labels = usePropertyLabels();
  // The same clock as the badge by the ticket's title, so the two never say different times.
  const sla = useLiveSla(ticket.sla);
  return (
    <PropertyCard
      title={t('tickets.sla.title')}
      titleBadge={
        sla.status === 'none' ? undefined : <TicketSlaBadge sla={ticket.sla} />
      }
      variant='inline'
      framed={false}
      labels={labels}
    >
      {sla.status === 'none' ? (
        <p className='text-sm text-muted-foreground'>
          {t('tickets.sla.noTargets')}
        </p>
      ) : (
        <>
          {/* Next response only once it has something to say: it starts with a customer's message after a reply. */}
          {SLA_KINDS.filter(
            (kind) =>
              kind !== 'nextResponse' || sla.timers[kind].state !== 'none',
          ).map((kind) => (
            <PropertyRow key={kind} label={t(`services.kind.${kind}`)}>
              <TimerValue
                kind={kind}
                timer={sla.timers[kind]}
                format={format}
              />
            </PropertyRow>
          ))}
          <PropertyRow label={t('tickets.sla.pausedTotal')}>
            <span className='block py-1'>
              {format.duration(sla.pausedMinutes)}
            </span>
          </PropertyRow>
          {sla.hours ? (
            <PropertyRow label={t('tickets.sla.hours')}>
              <span className='block py-1 break-words'>
                {serviceFormat.hours({
                  hoursMode: sla.hours.mode,
                  workDays: sla.hours.workDays,
                  dayStart: sla.hours.dayStart,
                  dayEnd: sla.hours.dayEnd,
                  timezone: sla.hours.timezone,
                })}
              </span>
            </PropertyRow>
          ) : null}
        </>
      )}
    </PropertyCard>
  );
}

function TimerValue({
  kind,
  timer,
  format,
}: {
  readonly kind: (typeof SLA_KINDS)[number];
  readonly timer: LiveTimer;
  readonly format: ReturnType<typeof useTicketFormat>;
}): ReactElement {
  const { t } = useTranslation();
  const lines: string[] = [];
  switch (timer.state) {
    case 'none':
      lines.push(t('tickets.sla.none'));
      break;
    case 'paused':
      lines.push(t('tickets.sla.paused'));
      break;
    case 'met':
      lines.push(
        timer.at
          ? t('tickets.sla.metAt', { time: format.dateTime(timer.at) })
          : t('tickets.sla.status.ok'),
      );
      break;
    case 'breached':
      lines.push(t('tickets.sla.status.breached'));
      if (timer.at)
        lines.push(
          kind === 'resolution'
            ? t('tickets.sla.completedLate', {
                time: format.dateTime(timer.at),
              })
            : t('tickets.sla.respondedLate', {
                time: format.dateTime(timer.at),
              }),
        );
      else if (timer.remainingMinutes !== null)
        lines.push(
          t('tickets.sla.overdue', {
            duration: format.duration(-timer.remainingMinutes),
          }),
        );
      break;
    default:
      if (timer.remainingMinutes !== null)
        lines.push(
          timer.remainingMinutes >= 0
            ? t('tickets.sla.remaining', {
                // By the second once at risk, as the badge by the title says it.
                duration:
                  timer.state === 'warning' && timer.secondsLeft !== null
                    ? secondsClock(Math.max(0, timer.secondsLeft))
                    : format.duration(timer.remainingMinutes),
              })
            : t('tickets.sla.overdue', {
                duration: format.duration(-timer.remainingMinutes),
              }),
        );
      if (timer.dueAt)
        lines.push(
          t('tickets.sla.dueAt', { time: format.dateTime(timer.dueAt) }),
        );
  }
  return (
    <span className='flex flex-col py-1'>
      {lines.map((line, index) => (
        <span
          key={line}
          className={
            index === 0 ? 'tabular-nums' : 'text-xs text-muted-foreground'
          }
        >
          {line}
        </span>
      ))}
    </span>
  );
}
