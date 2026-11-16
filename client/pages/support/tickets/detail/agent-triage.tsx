import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { CheckIcon, SparklesIcon, XIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';

import { Button } from '#components/ui/button';

import { PriorityBadge, TagBadge } from '../../badges.js';
import { RelativeTime } from '../../relative-time.js';
import { useInlineSave } from '../../use-inline-save.js';
import type { Priority } from '../../values.js';
import type { TicketFormat } from '../format.js';
import type { TicketDetail } from '../types.js';
import { AgentSource } from './agent-source.js';
import {
  acceptedValues,
  suggestionsChanged,
  type Triage,
  triageItems,
  type TriageSuggestion,
  triageSentence,
} from './agent-triage-data.js';

/** What a person may do with the triage still waiting: decide its proposals where they read it, as on the Agent card. */
export interface TriageDecisions {
  readonly ticket: TicketDetail;
  readonly onSaved: (ticket: TicketDetail) => void;
  readonly onNotFound: () => void;
}

/**
 * A triage between the timeline's entries, drawn as an activity is, with its reason a click away. Staff only. The
 * latest one, while its proposals wait, offers them to accept or reject; the rest are the record of what became of them.
 */
export function TriageActivity({
  triage,
  format,
  decisions,
}: {
  readonly triage: Triage;
  readonly format: TicketFormat;
  /** Given for the triage still waiting, to someone who may handle the ticket. */
  readonly decisions?: TriageDecisions;
}): ReactElement {
  const { t } = useTranslation();
  const waiting = decisions
    ? triage.suggestions.filter((item) => item.status === 'pending')
    : [];
  return (
    <div className='flex items-start gap-2 text-xs text-muted-foreground'>
      <span className='relative w-8 shrink-0 self-stretch' aria-hidden='true'>
        <span
          data-activity-rail=''
          className='absolute top-[0.5lh] bottom-[calc(100%-0.5lh)] inset-x-0 mx-auto w-px bg-muted-foreground/30'
        />
        <span className='relative flex h-[1lh] items-center justify-center'>
          <span className='rounded-full bg-background p-0.5'>
            <SparklesIcon className='size-3' />
          </span>
        </span>
      </span>
      <div className='min-w-0 flex-1 px-3'>
        {/* The time runs on after the words, as an activity's does. */}
        <p className='break-words'>
          {waiting.length && decisions
            ? t('ticketAgent.triage.waiting')
            : triageSentence(triage, t)}
          <RelativeTime
            at={triage.at}
            full={format.fullDateTime(triage.at)}
            className='ml-2.5 whitespace-nowrap'
          />
          {/* What started it, and how it got there a click away. */}
          <AgentSource
            className='ml-2.5'
            source={triage}
            target={{ runId: triage.runId }}
          />
        </p>
        {waiting.length && decisions ? (
          <WaitingProposals
            triage={triage}
            waiting={waiting}
            decisions={decisions}
          />
        ) : null}
        {triage.reason ? (
          <details className='group mt-0.5'>
            <summary className='w-fit cursor-pointer select-none hover:text-primary'>
              {t('ticketAgent.triage.reason')}
            </summary>
            <p className='mt-1 break-words whitespace-pre-wrap'>
              {triage.reason}
            </p>
          </details>
        ) : null}
      </div>
    </div>
  );
}

/** The proposals still waiting, each to accept or reject, and all of them at once; what was decided already says so. */
function WaitingProposals({
  triage,
  waiting,
  decisions,
}: {
  readonly triage: Triage;
  readonly waiting: readonly TriageSuggestion[];
  readonly decisions: TriageDecisions;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { ticket, onSaved, onNotFound } = decisions;
  const path = `tickets/${encodeURIComponent(ticket.id)}`;
  const { saving, errors, save } = useInlineSave<TicketDetail>({
    path,
    record: ticket,
    onSaved: (saved) => {
      onSaved(saved);
      suggestionsChanged(ticket.id);
    },
    onNotFound,
    // Decided by someone else, or overtaken by a newer message, since it was read: nothing was changed.
    fieldMessage: (_, reason) =>
      reason === 'SUGGESTION_SETTLED'
        ? t('ticketAgent.settled')
        : t('supportEdit.saveFailed'),
  });
  const [rejecting, setRejecting] = useState<string>();
  const busy = saving !== null || rejecting !== undefined;
  const accept = async (chosen: readonly TriageSuggestion[]): Promise<void> => {
    const saved = await save(
      'agent',
      null,
      acceptedValues(ticket.tags, chosen),
    );
    // Refused: read what became of them again.
    if (!saved) suggestionsChanged(ticket.id);
  };
  const reject = async (item: TriageSuggestion): Promise<void> => {
    setRejecting(item.id);
    try {
      await api.request({
        path: `${path}/agentSuggestions/${encodeURIComponent(item.id)}/reject`,
        method: 'POST',
      });
    } catch {
      toaster.show({ type: 'error', title: t('ticketAgent.rejectFailed') });
    } finally {
      setRejecting(undefined);
      suggestionsChanged(ticket.id);
    }
  };
  const decided = triage.suggestions.filter(
    (item) => item.status !== 'pending',
  );
  // The priority first, as the card shows it.
  const chip = (item: TriageSuggestion) => {
    const label =
      item.action === 'addTag'
        ? t('ticketAgent.addTag')
        : item.action === 'setProblemType'
          ? t('ticketAgent.setProblemType')
          : t('ticketAgent.setPriority');
    const name =
      item.tag?.name ??
      (item.action === 'setProblemType'
        ? t(`problemTypes.${item.value}`)
        : label);
    return (
      <li
        key={item.id}
        className='flex items-center gap-1 rounded-md border bg-background py-0.5 pr-0.5 pl-1.5 text-sm text-foreground'
      >
        <span className='sr-only'>{label}</span>
        {item.tag ? (
          <TagBadge tag={item.tag} />
        ) : item.action === 'setProblemType' ? (
          <span className='px-0.5 text-xs'>{name}</span>
        ) : (
          <PriorityBadge priority={item.value as Priority} />
        )}
        <Button
          variant='ghost'
          size='icon-xs'
          disabled={busy}
          aria-label={`${t('ticketAgent.accept')} ${name}`}
          title={t('ticketAgent.accept')}
          onClick={() => void accept([item])}
        >
          <CheckIcon />
        </Button>
        <Button
          variant='ghost'
          size='icon-xs'
          disabled={busy}
          aria-label={`${t('ticketAgent.reject')} ${name}`}
          title={t('ticketAgent.reject')}
          onClick={() => void reject(item)}
        >
          <XIcon />
        </Button>
      </li>
    );
  };
  // The priority on a row of its own, the problem type on the next, then the tags; accepting them all closes the last row.
  const rows = [
    waiting.filter((item) => item.action === 'setPriority'),
    waiting.filter((item) => item.action === 'setProblemType'),
    waiting.filter((item) => item.action === 'addTag'),
  ].filter((row) => row.length > 0);
  return (
    <div className='mt-1.5 flex flex-col gap-1.5'>
      {rows.map((row, index) => {
        const heading =
          row[0].action === 'setPriority'
            ? t('ticketAgent.triage.priorityRow')
            : row[0].action === 'setProblemType'
              ? t('ticketAgent.triage.problemTypeRow')
              : t('ticketAgent.triage.tagsRow');
        return (
          // Each row named, its chips beside the name and wrapping under one another rather than under it.
          <div key={row[0].action} className='flex items-start gap-2'>
            <span className='w-14 shrink-0 leading-7'>{heading}</span>
            <ul
              aria-label={heading}
              className='flex min-w-0 flex-wrap items-center gap-1.5'
            >
              {row.map(chip)}
              {index === rows.length - 1 && waiting.length > 1 ? (
                <li>
                  <Button
                    variant='outline'
                    size='xs'
                    disabled={busy}
                    onClick={() => void accept(waiting)}
                  >
                    {t('ticketAgent.acceptAll')}
                  </Button>
                </li>
              ) : null}
            </ul>
          </div>
        );
      })}
      {errors.agent ? (
        <p role='alert' className='text-destructive'>
          {errors.agent}
        </p>
      ) : null}
      {decided.length ? (
        <p className='break-words'>{triageItems(decided, t)}</p>
      ) : null}
    </div>
  );
}
