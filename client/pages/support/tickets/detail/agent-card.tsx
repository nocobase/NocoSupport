import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { CheckIcon, SparklesIcon, XIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { Link, useLocation } from 'react-router';

import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { useListData } from '#hooks/use-list-data';

import { PriorityBadge, TagBadge } from '../../badges.js';
import { useInlineSave } from '../../use-inline-save.js';
import type { Priority } from '../../values.js';
import type { TagRef, TicketDetail } from '../types.js';
import { TicketAssistant } from './ticket-assistant.js';

/** `GET tickets/:id/agentInsights`. */
interface Insights {
  readonly enabled: boolean;
  readonly summary: {
    readonly state: 'off' | 'none' | 'needed' | 'pending' | 'ready' | 'failed';
    readonly text: string | null;
  };
  readonly triagePending: boolean;
  readonly customerReply: {
    readonly runId: string;
    readonly handoff: { readonly reason: string; readonly note: string } | null;
    /** It sent the reply to the customer itself. */
    readonly sent: boolean;
    /** What it sent was marked wrong, or the customer asked for a person after it. */
    readonly flagged: boolean;
  } | null;
  readonly suggestions: readonly Suggestion[];
  /** The same problem reported by other customers, for this ticket's owner to link to one task. */
  readonly groups: readonly Group[];
  /** A request the customer made that only an approval grants, prepared for the owner to start one. */
  readonly request: {
    readonly suggestionId: string;
    readonly item: string;
    readonly amount: number | null;
    readonly summary: string;
  } | null;
}
interface Group {
  readonly suggestionId: string;
  readonly theme: string;
  readonly reason: string;
  readonly others: number;
  readonly task: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
  } | null;
}
interface Suggestion {
  readonly id: string;
  readonly action: 'addTag' | 'setPriority';
  readonly value: string;
  readonly tag: {
    readonly id: string;
    readonly name: string;
    readonly color: TagRef['color'];
  } | null;
  readonly reason: string;
}

/** Long enough not to press on the server, short enough that what someone is waiting for appears as it is written. */
const POLL_MS = 3000;

/**
 * What the agents say about a ticket, at the top of its side column: a summary for whoever just opened it, and what they
 * propose for a person to accept or reject. Accepting goes through the ticket's ordinary update.
 */
export function TicketAgentCard({
  ticket,
  onSaved,
  onNotFound,
  revision,
  onAssisted,
}: {
  readonly ticket: TicketDetail;
  readonly onSaved: (ticket: TicketDetail) => void;
  readonly onNotFound: () => void;
  /** The ticket's reads (Refresh, polling, a write) move it, and the card reads again. */
  readonly revision: number;
  /** The assistant may have written to the ticket: read it again. */
  readonly onAssisted: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const location = useLocation();
  const path = `tickets/${encodeURIComponent(ticket.id)}`;
  const { data, reload } = useListData<{ data: Insights }>(
    `${path}/agentInsights`,
    { keepPreviousData: true },
  );
  const insights = data?.data;
  const { saving, save } = useInlineSave<TicketDetail>({
    path,
    record: ticket,
    onSaved: (saved) => {
      onSaved(saved);
      reload();
    },
    onNotFound,
    fieldMessage: () => t('supportEdit.saveFailed'),
  });
  const [rejecting, setRejecting] = useState<string>();
  const [flagging, setFlagging] = useState(false);
  const [grouping, setGrouping] = useState<string>();
  const [dismissing, setDismissing] = useState(false);

  // The ticket moved: read again. The first read is the hook's own.
  const seenRevisionRef = useRef(revision);
  useEffect(() => {
    if (seenRevisionRef.current === revision) return;
    seenRevisionRef.current = revision;
    reload();
  }, [revision, reload]);

  const summaryState = insights?.summary.state;
  const waiting = summaryState === 'pending' || insights?.triagePending;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(reload, POLL_MS);
    return () => window.clearTimeout(timer);
  }, [waiting, reload, data]);

  const request = useCallback(async (): Promise<void> => {
    try {
      await api.request({ path: `${path}/agentSummary`, method: 'POST' });
    } finally {
      reload();
    }
  }, [api, path, reload]);
  // Asked once for each ticket as it stands, by whoever opens it: nobody pays for a summary nobody reads.
  const askedRef = useRef<string>(undefined);
  const askKey = `${ticket.id}:${ticket.version}`;
  useEffect(() => {
    if (summaryState !== 'needed' || askedRef.current === askKey) return;
    askedRef.current = askKey;
    void request();
  }, [summaryState, askKey, request]);

  if (!insights) return null;
  const suggestions = insights.suggestions;
  const handedOver = Boolean(insights.customerReply?.handoff);
  const groups = insights.groups ?? [];
  const asked = insights.request ?? null;
  const sentReply = insights.customerReply?.sent
    ? insights.customerReply
    : null;
  const hasSummary =
    Boolean(insights.summary.text) ||
    summaryState === 'pending' ||
    summaryState === 'failed';
  if (
    !insights.enabled &&
    !handedOver &&
    !sentReply &&
    !groups.length &&
    !asked &&
    !hasSummary &&
    !suggestions.length &&
    !insights.triagePending
  )
    return null;

  const accept = (chosen: readonly Suggestion[]): void => {
    const tagIds = chosen.flatMap((item) =>
      item.action === 'addTag' ? [item.value] : [],
    );
    const priority = chosen.find((item) => item.action === 'setPriority');
    void save('agent', null, {
      suggestionIds: chosen.map((item) => item.id),
      ...(tagIds.length
        ? { tagIds: [...ticket.tags.map((tag) => tag.id), ...tagIds] }
        : {}),
      ...(priority ? { priority: priority.value } : {}),
    });
  };
  const reject = async (item: Suggestion): Promise<void> => {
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
      reload();
    }
  };
  // The reply stays with the customer; marking it counts against the agent sending again.
  const flag = async (runId: string): Promise<void> => {
    setFlagging(true);
    try {
      await api.request({
        path: `${path}/agentReplies/${encodeURIComponent(runId)}/flag`,
        method: 'POST',
      });
    } catch {
      toaster.show({ type: 'error', title: t('ticketAgent.flagFailed') });
    } finally {
      setFlagging(false);
      reload();
    }
  };
  // Linking writes what linking by hand does, and a task the grouping has not got yet is created by whoever accepts first.
  const decideGroup = async (group: Group, accept: boolean): Promise<void> => {
    setGrouping(group.suggestionId);
    const id = encodeURIComponent(group.suggestionId);
    try {
      if (accept) {
        const { data } = await api.request<{
          data: { task: { number: number }; created: boolean };
        }>({ path: `${path}/agentGroups/${id}/accept`, method: 'POST' });
        toaster.show({
          type: 'success',
          title: t(
            data.created
              ? 'ticketAgent.groupCreated'
              : 'ticketAgent.groupLinked',
            { number: data.task.number },
          ),
        });
        onAssisted();
      } else
        await api.request({
          path: `${path}/agentSuggestions/${id}/reject`,
          method: 'POST',
        });
    } catch {
      toaster.show({ type: 'error', title: t('ticketAgent.groupFailed') });
    } finally {
      setGrouping(undefined);
      reload();
    }
  };
  // Set aside when it is not something to approve after all; the approval itself is started from the button.
  const dismissRequest = async (suggestionId: string): Promise<void> => {
    setDismissing(true);
    try {
      await api.request({
        path: `${path}/agentSuggestions/${encodeURIComponent(suggestionId)}/reject`,
        method: 'POST',
      });
    } catch {
      toaster.show({ type: 'error', title: t('ticketAgent.rejectFailed') });
    } finally {
      setDismissing(false);
      reload();
    }
  };
  const busy = saving !== null || rejecting !== undefined;
  const reason = suggestions[0]?.reason;

  return (
    <section
      aria-label={t('ticketAgent.title')}
      className='flex flex-col gap-3 border-b pb-4'
    >
      <div className='flex items-center justify-between gap-2'>
        <h2 className='flex items-center gap-1.5 text-xs font-medium text-muted-foreground'>
          <SparklesIcon className='size-3.5' aria-hidden />
          {t('ticketAgent.title')}
        </h2>
        {insights.enabled ? (
          <TicketAssistant ticketId={ticket.id} onChanged={onAssisted} />
        ) : null}
      </div>
      {insights.customerReply?.handoff ? (
        <div
          role='note'
          className='flex flex-col gap-1 rounded-md bg-(--status-warning-background) p-2 text-xs'
        >
          <p className='font-medium text-(--status-warning)'>
            {t('ticketAgent.handoffTitle', {
              reason: t(
                `ticketAgent.handoffReasons.${insights.customerReply.handoff.reason}`,
                {
                  defaultValue: t('ticketAgent.handoffReasons.noKnowledge'),
                },
              ),
            })}
          </p>
          {insights.customerReply.handoff.note ? (
            <p>{insights.customerReply.handoff.note}</p>
          ) : null}
        </div>
      ) : null}
      {sentReply ? (
        <div
          role='note'
          className='flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted p-2 text-xs'
        >
          <p>
            {sentReply.flagged
              ? t('ticketAgent.sentFlagged')
              : t('ticketAgent.sentReply')}
          </p>
          {sentReply.flagged || !ticket.can.handle ? null : (
            <Button
              variant='outline'
              size='xs'
              disabled={flagging}
              onClick={() => void flag(sentReply.runId)}
            >
              {t('ticketAgent.flag')}
            </Button>
          )}
        </div>
      ) : null}
      {asked ? (
        <div
          role='note'
          className='flex flex-col gap-1.5 rounded-md bg-muted p-2 text-xs'
        >
          <p className='font-medium'>
            {t('ticketAgent.requestTitle', {
              item: t(`approvals.items.${asked.item}`, {
                defaultValue: asked.item,
              }),
            })}
          </p>
          <p className='text-muted-foreground'>{asked.summary}</p>
          {ticket.can.handle ? (
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                size='xs'
                nativeButton={false}
                render={
                  <Link
                    to={{ pathname: 'new-approval', search: location.search }}
                    state={{
                      agentRequest: {
                        suggestionId: asked.suggestionId,
                        itemKey: asked.item,
                        amount: asked.amount,
                        description: asked.summary,
                      },
                    }}
                  />
                }
              >
                {t('ticketAgent.requestStart')}
              </Button>
              <Button
                variant='ghost'
                size='xs'
                disabled={dismissing}
                onClick={() => void dismissRequest(asked.suggestionId)}
              >
                {t('ticketAgent.requestDismiss')}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
      {groups.map((group) => (
        <div
          key={group.suggestionId}
          role='note'
          className='flex flex-col gap-1.5 rounded-md bg-muted p-2 text-xs'
        >
          <p className='font-medium'>
            {t('ticketAgent.groupTitle', { theme: group.theme })}
          </p>
          <p className='text-muted-foreground'>
            {t('ticketAgent.groupOthers', { count: group.others })}
            {group.reason ? ` ${group.reason}` : ''}
          </p>
          {ticket.can.handle ? (
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                size='xs'
                disabled={grouping !== undefined}
                onClick={() => void decideGroup(group, true)}
              >
                {group.task
                  ? t('ticketAgent.groupLink', {
                      number: group.task.number,
                      title: group.task.title,
                    })
                  : t('ticketAgent.groupCreate')}
              </Button>
              <Button
                variant='ghost'
                size='xs'
                disabled={grouping !== undefined}
                onClick={() => void decideGroup(group, false)}
              >
                {t('ticketAgent.groupReject')}
              </Button>
            </div>
          ) : null}
        </div>
      ))}
      {insights.summary.text ? (
        <p className='text-sm' title={t('ticketAgent.source')}>
          {insights.summary.text}
        </p>
      ) : summaryState === 'pending' ? (
        <div
          role='status'
          aria-label={t('ticketAgent.summarizing')}
          className='flex flex-col gap-1.5'
        >
          <Skeleton className='h-3.5 w-full' />
          <Skeleton className='h-3.5 w-4/5' />
        </div>
      ) : null}
      {summaryState === 'failed' ? (
        <div className='flex items-center gap-2 text-xs text-muted-foreground'>
          {t('ticketAgent.summaryFailed')}
          <Button variant='link' size='xs' onClick={() => void request()}>
            {t('ticketAgent.retry')}
          </Button>
        </div>
      ) : null}
      {suggestions.length ? (
        <div className='flex flex-col gap-2'>
          <div className='flex items-center justify-between gap-2'>
            <h3 className='text-xs text-muted-foreground'>
              {t('ticketAgent.suggestions')}
            </h3>
            {ticket.can.handle && suggestions.length > 1 ? (
              <Button
                variant='outline'
                size='xs'
                disabled={busy}
                onClick={() => accept(suggestions)}
              >
                {t('ticketAgent.acceptAll')}
              </Button>
            ) : null}
          </div>
          <ul className='flex flex-col gap-1'>
            {suggestions.map((item) => {
              const label =
                item.action === 'addTag'
                  ? t('ticketAgent.addTag')
                  : t('ticketAgent.setPriority');
              return (
                <li
                  key={item.id}
                  className='flex min-h-7 items-center justify-between gap-2'
                >
                  <span className='flex min-w-0 items-center gap-1.5 text-sm'>
                    <span className='sr-only'>{label}</span>
                    {item.tag ? (
                      <TagBadge tag={item.tag} />
                    ) : (
                      <PriorityBadge priority={item.value as Priority} />
                    )}
                  </span>
                  {ticket.can.handle ? (
                    <span className='flex shrink-0 items-center'>
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <Button
                              variant='ghost'
                              size='icon-xs'
                              disabled={busy}
                              aria-label={`${t('ticketAgent.accept')} ${item.tag?.name ?? label}`}
                              onClick={() => accept([item])}
                            />
                          }
                        >
                          <CheckIcon />
                        </TooltipTrigger>
                        <TooltipContent>
                          {t('ticketAgent.accept')}
                        </TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <Button
                              variant='ghost'
                              size='icon-xs'
                              disabled={busy}
                              aria-label={`${t('ticketAgent.reject')} ${item.tag?.name ?? label}`}
                              onClick={() => void reject(item)}
                            />
                          }
                        >
                          <XIcon />
                        </TooltipTrigger>
                        <TooltipContent>
                          {t('ticketAgent.reject')}
                        </TooltipContent>
                      </Tooltip>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {reason ? (
            <p className='text-xs text-muted-foreground'>{reason}</p>
          ) : null}
        </div>
      ) : insights.triagePending ? (
        <p role='status' className='text-xs text-muted-foreground'>
          {t('ticketAgent.thinking')}
        </p>
      ) : null}
    </section>
  );
}
