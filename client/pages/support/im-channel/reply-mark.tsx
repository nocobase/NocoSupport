import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { RotateCwIcon } from 'lucide-react';
import { cn } from 'cn';

import { Button } from '#components/ui/button';

import { TicketChannelIcon } from '../tickets/channel.js';
import type { TicketSource } from '../tickets/types.js';
import type { AckDelivery } from './acknowledgement-lines.js';
import { Hint } from '#components/hint';
import { CutHint } from '../truncated.js';

/**
 * Beside a reply's time, where it went as a mail's goes: the channel's mark, the bot that posted it, and how its send
 * fared, and a button sending a failed one again.
 */
export function ImSentMark({
  source,
  delivery,
  bot,
  onRetry,
}: {
  readonly source: TicketSource;
  readonly delivery: AckDelivery;
  /** The name the customer sees it under, where the channel keeps one: which bot posted it. */
  readonly bot?: string | null;
  /** Sends it again, for who may handle the ticket. */
  readonly onRetry?: () => void;
}): ReactElement {
  const { t } = useTranslation();
  // A failure the channel explained is said as such: a thread closed in the chat, or a chat's window passed.
  const state =
    (delivery.state === 'failed' ? whyNotSent(delivery.error, t) : null) ??
    t(`imChannel.ackStatus.${delivery.state}`);
  // Who the customer sees it from, by name alone: the channel's mark before it says where. Until 2026-12-09 it said
  // what the name is, "Bot" or "Business account", which told the team nothing.
  const status = bot
    ? t('imChannel.replyMark.from', { bot, status: state })
    : state;
  return (
    // One line, the mark level with it, the words cut short with the whole on hover where the column is narrow.
    <span className='inline-flex max-w-full min-w-0 items-center gap-1.5'>
      <span
        className={cn(
          'inline-flex min-w-0 items-center gap-1 text-xs',
          delivery.state === 'failed'
            ? 'text-destructive'
            : 'text-muted-foreground',
        )}
      >
        <TicketChannelIcon
          source={source}
          colored
          className='size-3.5 shrink-0'
        />
        <CutHint text={status} render={<span className='min-w-0 truncate' />}>
          {status}
        </CutHint>
      </span>
      <RetryButton delivery={delivery} onRetry={onRetry} />
    </span>
  );
}

/** Why a send failed, in words, where the channel's code says it; null for any other failure. */
function whyNotSent(
  error: string | null | undefined,
  t: (key: string, options?: Record<string, unknown>) => string,
): string | null {
  switch (error) {
    case 'TOPIC_CLOSED':
      return t('imChannel.replyMark.topicClosed');
    case 'meta_131047':
      return t('imChannel.panel.windowClosed', { hours: 24 });
    case 'WINDOW_CLOSED':
    case 'wechat_fail_4':
      return t('imChannel.panel.windowClosed', { hours: 48 });
    case 'TOO_MANY_MESSAGES':
    case 'wechat_fail_6':
      return t('imChannel.panel.messagesUsed');
    case 'meta_132001':
    case 'meta_132015':
    case 'meta_132016':
      return t('imChannel.panel.templateUnavailable');
    default:
      return null;
  }
}

/**
 * Beside a send that failed, sending it again, in the primary colour as the step that is due; none for one whose thread
 * was closed in the chat, which no retry helps.
 */
export function RetryButton({
  delivery,
  onRetry,
}: {
  readonly delivery: AckDelivery;
  readonly onRetry?: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  if (
    !onRetry ||
    delivery.state !== 'failed' ||
    delivery.error === 'TOPIC_CLOSED'
  )
    return null;
  return (
    <Button
      size='xs'
      variant='ghost'
      className='h-5 gap-1 px-1.5 text-xs text-primary hover:bg-primary/10 hover:text-primary'
      onClick={onRetry}
    >
      <RotateCwIcon data-icon='inline-start' className='size-3' />
      {t('imChannel.panel.retry')}
    </Button>
  );
}

/** Beside a reply a colleague wrote in the customer's chat itself: the channel's mark, and that it was said there. */
export function ImRepliedThereMark({
  source,
}: {
  readonly source: TicketSource;
}): ReactElement {
  const { t } = useTranslation();
  const channel = t(`imChannel.replyMark.channels.${source}`);
  return (
    <Hint
      text={t('imChannel.replyMark.inChannelHint', { channel })}
      render={
        <span className='inline-flex items-center gap-1 text-xs text-muted-foreground' />
      }
    >
      <TicketChannelIcon source={source} colored className='size-3.5' />
      {t('imChannel.replyMark.inChannel', { channel })}
    </Hint>
  );
}
