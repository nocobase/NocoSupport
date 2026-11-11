import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';

type ConnectionState = 'off' | 'connecting' | 'connected' | 'error';

/** How a group channel's connection stands, as a quiet label: the same on its page and on its card in Channels. */
const CONNECTION_TONE = {
  off: 'neutral',
  connecting: 'neutral',
  connected: 'success',
  error: 'warning',
} as const satisfies Record<ConnectionState, string>;

export function ConnectionBadge({
  state,
}: {
  readonly state: string;
}): ReactElement {
  const { t } = useTranslation();
  const known: ConnectionState =
    state in CONNECTION_TONE ? (state as ConnectionState) : 'off';
  return (
    <StatusBadge size='sm' tone={CONNECTION_TONE[known]}>
      {t(`imChannel.state.${known}`)}
    </StatusBadge>
  );
}
