import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { cn } from 'cn';

import { TicketChannelIcon } from '../tickets/channel.js';
import type { TicketSource } from '../tickets/types.js';
import type { AckDelivery } from './acknowledgement-lines.js';

// The channels where one person writes to you alone: a reply comes from the business's own account, not a bot.
const ACCOUNT_CHANNELS: ReadonlySet<TicketSource> = new Set([
  'whatsapp',
  'wechat',
]);

/**
 * Beside a reply's time, where it went as a mail's goes: the channel's mark and how its send fared, saying on hover
 * that the customer sees it from the bot. A failed one is sent again from the channel's card on the right.
 */
export function ImSentMark({
  source,
  delivery,
}: {
  readonly source: TicketSource;
  readonly delivery: AckDelivery;
}): ReactElement {
  const { t } = useTranslation();
  const channel = t(`imChannel.replyMark.channels.${source}`);
  const status = t(`imChannel.ackStatus.${delivery.state}`);
  const hint = t(
    ACCOUNT_CHANNELS.has(source)
      ? 'imChannel.replyMark.sentAccount'
      : 'imChannel.replyMark.sentBot',
    { channel },
  );
  return (
    <span
      title={hint}
      aria-label={`${hint} · ${status}`}
      className={cn(
        'inline-flex items-center gap-1 text-xs',
        delivery.state === 'failed'
          ? 'text-destructive'
          : 'text-muted-foreground',
      )}
    >
      <TicketChannelIcon source={source} colored className='size-3.5' />
      <span aria-hidden>{status}</span>
    </span>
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
    <span
      title={t('imChannel.replyMark.inChannelHint', { channel })}
      className='inline-flex items-center gap-1 text-xs text-muted-foreground'
    >
      <TicketChannelIcon source={source} colored className='size-3.5' />
      {t('imChannel.replyMark.inChannel', { channel })}
    </span>
  );
}
