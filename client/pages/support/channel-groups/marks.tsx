import type { ReactElement } from 'react';

import { TicketChannelIcon } from '../tickets/channel.js';

// Each group channel's own mark in its colours, as a sidebar entry's icon: the entry is that channel's groups.

interface MarkProps {
  readonly className?: string;
}

export function FeishuGroupsMark({ className }: MarkProps): ReactElement {
  return <TicketChannelIcon source='feishu' colored className={className} />;
}

export function SlackGroupsMark({ className }: MarkProps): ReactElement {
  return <TicketChannelIcon source='slack' colored className={className} />;
}

export function DiscordGroupsMark({ className }: MarkProps): ReactElement {
  return <TicketChannelIcon source='discord' colored className={className} />;
}

export function TeamsGroupsMark({ className }: MarkProps): ReactElement {
  return <TicketChannelIcon source='teams' colored className={className} />;
}

export function WhatsappGroupsMark({ className }: MarkProps): ReactElement {
  return <TicketChannelIcon source='whatsapp' colored className={className} />;
}

export function WechatGroupsMark({ className }: MarkProps): ReactElement {
  return <TicketChannelIcon source='wechat' colored className={className} />;
}
