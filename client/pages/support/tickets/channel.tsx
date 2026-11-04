import { useTranslation } from '@nocobase/i18n/client';
import { UserPenIcon } from 'lucide-react';
import type { ComponentType, ReactElement } from 'react';

import {
  BRAND_MARK_PATH,
  BRAND_MARK_TRANSLATE,
  BRAND_MARK_VIEW_BOX,
} from '#components/brand-mark-geometry';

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

/** The channel a ticket came through: its icon and its name. */
export function TicketChannel({
  source,
}: {
  readonly source: TicketSource;
}): ReactElement {
  const { t } = useTranslation();
  const Icon = CHANNEL_ICONS[source];
  return (
    <span
      className='inline-flex items-center gap-1.5 py-1'
      data-channel={source}
    >
      <Icon aria-hidden='true' className='size-4 shrink-0' />
      {t(`tickets.source.${source}`)}
    </span>
  );
}
