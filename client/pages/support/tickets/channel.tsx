import { useTranslation } from '@nocobase/i18n/client';
import { UserPenIcon } from 'lucide-react';
import type { ComponentType, ReactElement } from 'react';

import {
  BRAND_MARK_PATH,
  BRAND_MARK_TRANSLATE,
  BRAND_MARK_VIEW_BOX,
} from '#components/brand-mark-geometry';
import { Badge } from '#components/ui/badge';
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
  portal: PortalIcon,
};

/**
 * The channel a ticket came through: its icon and its name, outlined because it is a fact about the ticket, where the
 * filled labels beside it are states. Nothing on the line names it, so hovering or focusing it says what it is.
 */
export function TicketChannel({
  source,
}: {
  readonly source: TicketSource;
}): ReactElement {
  const { t } = useTranslation();
  const Icon = CHANNEL_ICONS[source];
  return (
    <Tooltip>
      {/* Around the badge, not rendered as it: the trigger's own slot would replace the one the small size styles by. */}
      <TooltipTrigger render={<span className='inline-flex' tabIndex={0} />}>
        <Badge variant='outline' data-size='sm' data-channel={source}>
          <Icon aria-hidden='true' className='shrink-0' />
          {t(`tickets.source.${source}`)}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>{t('tickets.sourceHint')}</TooltipContent>
    </Tooltip>
  );
}
