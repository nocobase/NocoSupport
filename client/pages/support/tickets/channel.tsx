import { useTranslation } from '@nocobase/i18n/client';
import {
  BracesIcon,
  MailIcon,
  MessagesSquareIcon,
  UserPenIcon,
} from 'lucide-react';
import type { ComponentType, ReactElement } from 'react';

import {
  BRAND_MARK_PATH,
  BRAND_MARK_TRANSLATE,
  BRAND_MARK_VIEW_BOX,
} from '#components/brand-mark-geometry';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import type { TicketSource } from './types.js';

interface ChannelIconProps {
  readonly className?: string;
  readonly 'aria-hidden'?: 'true';
}

/** The portal is this product's own, so it wears the NocoBase mark. */
function PortalIcon(props: ChannelIconProps): ReactElement {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox={BRAND_MARK_VIEW_BOX}
      fill='currentColor'
      {...props}
    >
      <g transform={BRAND_MARK_TRANSLATE}>
        <path d={BRAND_MARK_PATH} />
      </g>
    </svg>
  );
}

/** One entry per channel, so a new channel cannot go without its icon: the service's own logo, where it has one. */
const CHANNEL_ICONS: Readonly<
  Record<TicketSource, ComponentType<ChannelIconProps>>
> = {
  manual: UserPenIcon,
  email: MailIcon,
  portal: PortalIcon,
  api: BracesIcon,
  feishu: MessagesSquareIcon,
};

/** A channel's icon alone, for beside its name. */
export function TicketChannelIcon({
  source,
}: {
  readonly source: TicketSource;
}): ReactElement {
  const Icon = CHANNEL_ICONS[source];
  return (
    <Icon
      aria-hidden='true'
      className='size-3.5 shrink-0 text-muted-foreground'
    />
  );
}

/**
 * The channel a ticket came through: its icon alone, a fact about the ticket beside the labels of its states. Hovering
 * or focusing it says which, and a screen reader reads the same words. In a row that is a link, the link keeps the one
 * tab stop.
 */
export function TicketChannel({
  source,
  inLink,
}: {
  readonly source: TicketSource;
  readonly inLink?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const Icon = CHANNEL_ICONS[source];
  const name = t('tickets.sourceHint', {
    name: t(`tickets.source.${source}`),
  });
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className='inline-flex text-muted-foreground'
            role='img'
            aria-label={name}
            tabIndex={inLink ? undefined : 0}
            data-channel={source}
          />
        }
      >
        <Icon aria-hidden='true' className='size-3.5 shrink-0' />
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  );
}
