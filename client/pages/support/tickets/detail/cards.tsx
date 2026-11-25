import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
import { CircleAlertIcon, CircleCheckIcon } from 'lucide-react';
import type { LifecycleClient } from '@nocobase/lifecycle/react';
import { type ReactElement, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';

import {
  PeopleAvatars,
  PropertyCard,
  PropertyMultiSelect,
  PropertyRow,
  PropertySelect,
} from '#components/property-fields';
import { Badge } from '#components/ui/badge';
import { Button } from '#components/ui/button';

import { CompanyLogo } from '../../companies/company-logo.js';
import { IM_SOURCES } from '../../im-channel/use-im-acknowledgements.js';
import { useImGroupPlace } from '../../im-channel/use-im-group-place.js';
import { useMailRecipients } from '../../mail/recipients.js';
import { EmptyValue } from '../../empty-value.js';

import { NobodyMark, PersonName } from '../../initial-avatar.js';
import { withPersonMarks } from '../../option-marks.js';
import { ClaimButton } from './claim-button.js';
import { PriorityBadge, TagBadge } from '../../badges.js';
import { RowError, RowLabel } from '../../inline-fields.js';
import { useServiceFormat } from '../../service-catalog/use-service-format.js';
import { ServiceLine } from '../../service-line.js';
import { useServiceExpiry } from '../../use-service-expiry.js';
import type { Named } from '../../types.js';
import { useAssigneeOptions } from '../../use-assignee-options.js';
import { useInlineSave } from '../../use-inline-save.js';
import { usePropertyLabels } from '../../use-property-labels.js';
import { PRIORITIES } from '../../values.js';
import { useTicketFormat } from '../format.js';
import { TicketChannelIcon } from '../channel.js';
import {
  SLA_KINDS,
  type TicketDetail,
  type TicketOptions,
  type TicketService,
} from '../types.js';
import { type LiveTimer, useLiveSla } from './live-sla.js';
import { TicketSlaResult } from './sla-badge.js';
import { TicketStatusField } from './status-field.js';
import { useTimerLines } from './timer-lines.js';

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
  // A ticket merged into another is read only: it is worked on there (the server refuses too, `TICKET_MERGED`).
  const merged = Boolean(ticket.mergedIntoId);
  const handle = ticket.can.handle && !denied && !merged;
  const assign = ticket.can.assign && !denied && !merged;
  const ownerOptions = useAssigneeOptions(assign, ticket.owner);
  // The owner is on the ticket already: not offered, nor listed, as a participant too.
  const people = usePeopleOptions(handle, ticket.participants)
    .filter((person) => person.value !== ticket.ownerId)
    .map((person) => ({
      ...person,
      render: <PersonName id={person.value} name={person.label} />,
    }));
  const participantIds = ticket.participants
    .map((person) => person.id)
    .filter((id) => id !== ticket.ownerId);
  const tagOptions = [
    ...(options?.tags ?? []).map((tag) => ({
      value: tag.id,
      label: tag.name,
      render: <TagBadge tag={tag} />,
    })),
    // A tag the ticket has that is no longer offered still reads as its name.
    ...ticket.tags
      .filter((tag) => !options?.tags.some((option) => option.id === tag.id))
      .map((tag) => ({
        value: tag.id,
        label: tag.name,
        disabled: true,
        render: <TagBadge tag={tag} />,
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
            <PriorityBadge priority={value as TicketDetail['priority']} />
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
          plain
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
          options={withPersonMarks(ownerOptions)}
          noneLabel={t('tickets.unassigned')}
          noneIcon={<NobodyMark />}
          value={ticket.ownerId}
          renderValue={(value) => (
            <PersonName
              id={value}
              name={
                ownerOptions.find((option) => option.value === value)?.label ??
                value
              }
            />
          )}
          disabled={!assign}
          onChange={(value) => void save('ownerId', value)}
        />
        {ticket.can.claim && !merged ? (
          // At the row's end under the pointer, left of the pencil when the owner can be changed, as a row's other
          // actions are; not a line of its own under the value. Always shown where nothing hovers.
          <span
            className={cn(
              'absolute top-px hidden h-6 items-center rounded-md px-1.5 group-focus-within/row:flex group-hover/row:flex group-has-[[data-editing]]/row:hidden! pointer-coarse:flex',
              assign ? 'right-7.5 bg-hover' : 'right-0.5 bg-card',
            )}
          >
            <ClaimButton
              ticket={ticket}
              onClaimed={onSaved}
              onStale={onChanged}
              variant='link'
            />
          </span>
        ) : null}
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
            plain
            value={participantIds}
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
          <span id={`${ID}-participants`} className='block py-1'>
            <EmptyValue />
          </span>
        )}
        <RowError message={errors.participantIds} />
      </PropertyRow>
      {/* What the customer said submitting it in the portal, not sure included; other tickets were not asked. */}
      {ticket.source === 'portal' || ticket.source === 'api' ? (
        <PropertyRow label={t('tickets.fields.impact')}>
          <span className='block py-1'>
            {ticket.impact
              ? t(`tickets.impact.${ticket.impact}`)
              : t('portal.new.impactNone')}
          </span>
        </PropertyRow>
      ) : null}
      <PropertyRow label={t('tickets.fields.source')}>
        <ChannelValue ticket={ticket} />
      </PropertyRow>
      {ticket.mergedFrom?.length ? (
        // What was said on them stays on them: each a click away, its number and title as a task's linked tickets.
        <PropertyRow label={t('tickets.fields.mergedFrom')}>
          <span className='flex min-w-0 flex-col gap-0.5 py-1'>
            {ticket.mergedFrom.map((one) => (
              <Link
                key={one.id}
                to={`/tickets/everything/${encodeURIComponent(one.id)}`}
                title={one.title}
                className='truncate hover:text-primary'
              >
                <span className='text-muted-foreground tabular-nums'>
                  {format.number(one.number)}
                </span>{' '}
                {one.title}
              </Link>
            ))}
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

/**
 * The channel a ticket came through, written out as its row and its top only mark it: the channel's mark and name, then
 * where in it, the group a chat ticket came from, the support mailbox a ticket by mail was written to, or the
 * customer's system an API ticket came from, with that system's own number for the ticket.
 */
function ChannelValue({
  ticket,
}: {
  readonly ticket: TicketDetail;
}): ReactElement {
  const { t } = useTranslation();
  const mail = useMailRecipients();
  const chat = IM_SOURCES.has(ticket.source);
  const group = useImGroupPlace(ticket.id, chat);
  const place = chat
    ? group
    : // A web form's ticket is answered by mail, but the customer wrote to no mailbox: only mail names one.
      ticket.source === 'email'
      ? mail?.data?.mailbox?.address
      : ticket.source === 'api'
        ? ticket.apiClientName
        : null;
  // The channel on its line, and where in it on a line of its own under it, quieter, from the mark's edge.
  return (
    <span className='flex min-w-0 flex-col py-1'>
      <span className='flex items-center gap-1.5'>
        <TicketChannelIcon source={ticket.source} colored className='size-4' />
        {t(`tickets.source.${ticket.source}`)}
      </span>
      {/* Where in the channel, and after it the other system's own number for the ticket when it gave one, as one
          run of words that wraps where the row ends. The number is what the row's copy button copies: it is what
          gets quoted back to the customer, not the channel's name. */}
      {place || ticket.externalId ? (
        <span className='wrap-break-word text-muted-foreground'>
          {place}
          {place && ticket.externalId ? ' · ' : null}
          {ticket.externalId ? (
            <span title={t('tickets.fields.externalId')}>
              {/* Said to be a number, so it is not read as part of the system's name. */}
              {t('tickets.fields.externalIdShort')}{' '}
              <span data-copy={ticket.externalId}>{ticket.externalId}</span>
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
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
  // Merged into another, its customer stays as it was: the merge required the same company and contact.
  const handle = ticket.can.handle && !denied && !ticket.mergedIntoId;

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
  const expiry = useServiceExpiry();
  let serviceNote: string | null = null;
  if (service?.termStatus && service.termStatus !== 'active')
    serviceNote =
      service.termStatus === 'expiring' && service.endDate
        ? expiry(service.endDate)
        : t(`companyServices.status.${service.termStatus}`);
  // The Service row chooses which of the company's services this ticket follows, so it offers a change only when there
  // is one to make: the company holds several, it holds one the ticket is not on, or the ticket is waiting for a choice.
  // The catalog default it may also list is only a fallback, and does not count.
  const held = (services.items ?? []).filter(
    (option) => option.companyServiceId !== null,
  );
  const heldIds = new Set(held.map((option) => option.id));
  const serviceChangeable =
    heldIds.size > 1 || (heldIds.size === 1 && !heldIds.has(service?.id ?? ''));
  // Opens the Service row's own editor, the one place a service is chosen (design §3.4).
  const openServiceEditor = (
    <Button
      variant='link'
      size='xs'
      className='h-auto p-0 text-xs font-normal'
      disabled={services.items === undefined}
      onClick={() =>
        document
          .getElementById(`${ID}-service`)
          ?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      }
    >
      {service
        ? t('tickets.customer.changeService')
        : t('tickets.customer.chooseService')}
    </Button>
  );

  return (
    <PropertyCard
      title={t('tickets.cards.customer')}
      variant='inline'
      framed={false}
      labels={labels}
    >
      {/* The logo and the short name on one line, the full name under them from the column's edge when they differ. */}
      <PropertyRow label={t('tickets.fields.company')}>
        <span className='flex flex-col gap-1 py-1 break-words'>
          <span className='flex items-start gap-1.5'>
            {/* As tall as a line of the name, so it sits level with the first line however the name wraps. */}
            {ticket.company ? (
              <CompanyLogo
                company={ticket.company}
                size='sm'
                className='size-5 [&_svg]:size-3'
              />
            ) : null}
            <span className='min-w-0'>
              {ticket.company && drawers && companiesView.can ? (
                <Link
                  to={`companies/${encodeURIComponent(ticket.company.id)}`}
                  className='hover:text-primary'
                >
                  {ticket.company.shortName || ticket.company.name}
                </Link>
              ) : (
                ticket.company?.shortName ||
                ticket.company?.name || <EmptyValue />
              )}
            </span>
          </span>
          {ticket.company?.shortName ? (
            <span className='text-xs text-muted-foreground'>
              {ticket.company.name}
            </span>
          ) : null}
        </span>
      </PropertyRow>
      <PropertyRow label={t('tickets.fields.contact')}>
        <span className='flex flex-wrap items-center gap-1.5 py-1 break-words'>
          {ticket.contact ? (
            <PersonName id={ticket.contact.id} name={ticket.contact.name}>
              {drawers && contactsView.can ? (
                <Link
                  to={`contacts/${encodeURIComponent(ticket.contact.id)}`}
                  className='hover:text-primary'
                >
                  {ticket.contact.name}
                </Link>
              ) : null}
            </PersonName>
          ) : (
            <EmptyValue />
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
              // As on the company list. A term in force is what's expected: only one that isn't says so.
              <ServiceLine
                name={service.name}
                note={serviceNote}
                expiring={service.termStatus === 'expiring'}
              />
            ) : (
              <EmptyValue />
            )
          }
          onChange={(value) => {
            if (value) void save('serviceId', value);
          }}
        />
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
        {/* The row already says it ended: this says what follows, and how to change it. */}
        {service?.termStatus === 'expired' && service.endDate ? (
          <p className='flex flex-wrap items-baseline gap-x-1.5 text-xs text-muted-foreground'>
            <span>
              {t('tickets.customer.expired', {
                date: format.date(service.endDate),
              })}
            </span>
            {handle && serviceChangeable ? openServiceEditor : null}
          </p>
        ) : null}
        <RowError message={errors.serviceId} />
      </PropertyRow>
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
        ticket.status === 'done' && sla.status !== 'none' ? (
          <TicketSlaResult sla={ticket.sla} />
        ) : undefined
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
          {/* Next response from the first reply on, while it can still run: it starts with a customer's message after a
              reply, and says so until then. */}
          {SLA_KINDS.filter(
            (kind) =>
              kind !== 'nextResponse' ||
              sla.timers[kind].state !== 'none' ||
              (sla.timers[kind].target !== null &&
                ticket.status !== 'done' &&
                (sla.timers.firstResponse.at !== null ||
                  sla.timers.firstResponse.target === null)),
          ).map((kind) => (
            <PropertyRow
              key={kind}
              label={t(`services.kind.${kind}`)}
              copyable={false}
            >
              <TimerValue kind={kind} timer={sla.timers[kind]} />
            </PropertyRow>
          ))}
          <PropertyRow label={t('tickets.sla.pausedTotal')} copyable={false}>
            <span className='block py-1'>
              {format.duration(sla.pausedMinutes)}
            </span>
          </PropertyRow>
          {sla.hours ? (
            <PropertyRow label={t('tickets.sla.hours')} copyable={false}>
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
}: {
  readonly kind: (typeof SLA_KINDS)[number];
  readonly timer: LiveTimer;
}): ReactElement {
  const lines = useTimerLines()(kind, timer);
  const outcome =
    timer.state === 'met'
      ? { Icon: CircleCheckIcon, colour: 'text-(--status-success)' }
      : timer.state === 'breached'
        ? { Icon: CircleAlertIcon, colour: 'text-destructive' }
        : null;
  return (
    <span className='flex flex-col py-1'>
      {lines.map((line, index) => (
        <span
          key={line}
          className={
            index > 0
              ? 'text-xs text-muted-foreground'
              : outcome
                ? `inline-flex items-center gap-1 font-medium tabular-nums ${outcome.colour}`
                : 'tabular-nums'
          }
        >
          {index === 0 && outcome ? (
            <outcome.Icon aria-hidden='true' className='size-4 shrink-0' />
          ) : null}
          {line}
        </span>
      ))}
    </span>
  );
}
