import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { CheckIcon, UserRoundIcon } from 'lucide-react';
import { type ReactElement, type ReactNode, useState } from 'react';

import { Input } from '#components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { cn } from 'cn';

import { changedRecord, reasonOf, statusOf } from '../../errors.js';
import { personMark } from '../../option-marks.js';
import { useAssigneeOptions } from '../../use-assignee-options.js';
import type { TicketDetail, TicketSummary } from '../types.js';

/** Nobody's: a dashed circle where a person's avatar would be. */
function NobodyMark(): ReactElement {
  return (
    <span
      aria-hidden='true'
      className='flex size-5 shrink-0 items-center justify-center rounded-full border border-dashed border-muted-foreground/40 [&_svg]:size-3'
    >
      <UserRoundIcon />
    </span>
  );
}

function OwnerMark({
  owner,
}: {
  readonly owner: TicketSummary['owner'];
}): ReactElement {
  return owner ? personMark(owner) : <NobodyMark />;
}

/** Who owns the ticket, by avatar, for whoever cannot change it. A hover says which. */
export function QueueOwner({
  owner,
}: {
  readonly owner: TicketSummary['owner'];
}): ReactElement {
  const { t } = useTranslation();
  const name = owner?.name ?? t('tickets.unassigned');
  return (
    <Tooltip>
      <TooltipTrigger render={<span className='flex' />}>
        <span className='sr-only'>{name}</span>
        <OwnerMark owner={owner} />
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  );
}

function OwnerOption({
  mark,
  label,
  chosen,
  onChoose,
}: {
  readonly mark: ReactNode;
  readonly label: string;
  readonly chosen: boolean;
  readonly onChoose: () => void;
}): ReactElement {
  return (
    <li>
      <button
        type='button'
        aria-pressed={chosen}
        className='flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground'
        onClick={onChoose}
      >
        {mark}
        <span className='min-w-0 flex-1 truncate'>{label}</span>
        {chosen ? <CheckIcon className='size-4 shrink-0' /> : null}
      </button>
    </li>
  );
}

/**
 * The same avatar, opening the people to give the ticket to, without opening the ticket. A row's summary has no version,
 * so the ticket is read first; a change someone else made in that moment is refused and said so.
 */
export function QueueOwnerPicker({
  ticket,
  onChanged,
}: {
  readonly ticket: Pick<TicketSummary, 'id' | 'owner' | 'ownerId'>;
  readonly onChanged: (ticketId: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const people = useAssigneeOptions(open, ticket.owner);
  const words = query.trim().toLowerCase();
  const shown = people.filter((person) =>
    person.label.toLowerCase().includes(words),
  );
  const name = ticket.owner?.name ?? t('tickets.unassigned');

  async function choose(ownerId: string | null): Promise<void> {
    setOpen(false);
    setQuery('');
    if (ownerId === ticket.ownerId) return;
    const path = `tickets/${encodeURIComponent(ticket.id)}`;
    setSaving(true);
    try {
      const { data } = await api.request<{ data: TicketDetail }>({ path });
      await api.request({
        path,
        method: 'PATCH',
        json: { version: data.version, ownerId },
      });
      onChanged(ticket.id);
    } catch (error: unknown) {
      const changed = changedRecord(error) !== undefined;
      if (changed) onChanged(ticket.id);
      toaster.show({
        type: 'error',
        title: t(
          changed
            ? 'support.saveError.changed'
            : statusOf(error) === 403
              ? 'support.error.forbidden'
              : reasonOf(error) === 'OWNER_INVALID'
                ? 'support.ownerInvalid'
                : 'support.saveError.failed',
        ),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery('');
      }}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              disabled={saving}
              aria-label={t('tickets.queue.changeOwner', { name })}
              className={cn(
                'flex rounded-full outline-none hover:ring-2 hover:ring-ring/50 focus-visible:ring-2 focus-visible:ring-ring aria-expanded:ring-2 aria-expanded:ring-ring/50',
                saving && 'opacity-50',
              )}
            />
          }
        >
          <OwnerMark owner={ticket.owner} />
        </TooltipTrigger>
        <TooltipContent>{name}</TooltipContent>
      </Tooltip>
      <PopoverContent align='end' className='w-60 gap-1 p-1'>
        <Input
          autoFocus
          value={query}
          aria-label={t('tickets.filters.searchOwner')}
          placeholder={t('tickets.filters.searchOwner')}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || !shown[0]) return;
            event.preventDefault();
            void choose(shown[0].value);
          }}
        />
        <ul className='flex max-h-64 flex-col overflow-y-auto'>
          {ticket.owner && !words ? (
            <OwnerOption
              mark={<NobodyMark />}
              label={t('tickets.unassigned')}
              chosen={false}
              onChoose={() => void choose(null)}
            />
          ) : null}
          {shown.map((person) => (
            <OwnerOption
              key={person.value}
              mark={personMark({ id: person.value, name: person.label })}
              label={person.label}
              chosen={person.value === ticket.ownerId}
              onChoose={() => void choose(person.value)}
            />
          ))}
          {shown.length === 0 ? (
            <li className='px-2 py-1.5 text-sm text-muted-foreground'>
              {t('support.picker.empty')}
            </li>
          ) : null}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
