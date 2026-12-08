// The Auto-replies tab on a chat connection's page (System settings › Connections › a connection): what Support's bot
// says to customers by itself on that platform, the same editor as the platform's own page under Support
// (`/settings/slack` and the others). The Connections page's cards open the connection's page rather than Support's,
// so without this tab the texts could only be reached by typing that address.
//
// Support keeps the texts per platform, not per connection, so every connection of a platform shows and saves the
// same ones. Reading and saving follow the platform's Support settings item (`support.slack` and the others), as on
// its own page; a platform Support does not answer on shows nothing.

import { useCan } from '@nocobase/app-plugin-authorization/client';
import type { ConnectionTabProps } from '@nocobase/app-plugin-connections/client';
import type { ReactElement } from 'react';

import { ImAutoRepliesSection } from '../pages/support/im-channel/auto-replies.js';

/** The chat platforms Support answers on, by platform id: its API path and whether a customer writes alone. */
const CHANNELS: Readonly<
  Record<string, { readonly base: string; readonly personal?: boolean }>
> = {
  slack: { base: 'supportSlack' },
  discord: { base: 'supportDiscord' },
  feishu: { base: 'supportFeishu' },
  teams: { base: 'supportTeams' },
  wechat: { base: 'supportWechat', personal: true },
  whatsapp: { base: 'supportWhatsapp', personal: true },
};

export function ConnectionAutoRepliesTab({
  connection,
}: ConnectionTabProps): ReactElement | null {
  const channel = Object.hasOwn(CHANNELS, connection.platform)
    ? CHANNELS[connection.platform]
    : undefined;
  const item = { type: 'settings', id: `support.${connection.platform}` };
  const read = useCan({ resource: item, action: 'read' });
  const update = useCan({ resource: item, action: 'update' });
  if (!channel || !read.can) return null;
  return (
    <ImAutoRepliesSection
      base={channel.base}
      channel={connection.platform}
      personal={channel.personal}
      editable={update.can}
      inTab
    />
  );
}
