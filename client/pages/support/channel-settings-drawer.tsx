import type { ReactElement, ReactNode } from 'react';

import { RouteDrawer } from '#components/route-drawer';

/**
 * A settings page's container in a drawer (`inDrawer`): the drawer's body already keeps the page's side padding, so
 * the page keeps only its own above and below. From lg up the body leaves scrolling to the page (`asPage`), so the
 * page scrolls itself, across the body's whole width, its scrollbar at the drawer's edge. The page's heading sits on the
 * line of the drawer's Open in full and Close, in its top right corner, its own actions just before them, a button's gap away: one row.
 * `pt-3.5` is what puts it there: under the body's one-pixel edge, a title's line or a button of the default height is
 * then centred where those two are (`top-4`, a button of `size-7`). A record's page in a drawer keeps to the same line
 * (`COLUMNS_IN_DRAWER`), so every drawer's title has the same room above it.
 */
export const SETTINGS_IN_DRAWER =
  // The scrollbar's room is kept on both edges (`scrollbar-gutter`), so the page stands as far from the drawer's
  // left edge as from its scrollbar, where it stood a scrollbar's width further from the right.
  'px-0 pt-3.5 sm:px-0 sm:pt-3.5 md:px-0 md:pt-3.5 lg:-mx-8 lg:h-full lg:w-auto lg:overflow-y-auto lg:px-8 lg:[scrollbar-gutter:stable_both-edges] [&>header]:pr-13';

/**
 * A channel's settings in a drawer over its page under Service > Channels (mail, a channel's groups, form requests):
 * the settings page itself, as on its own (`asPage`), with a way to open that page in full.
 */
export function ChannelSettingsDrawer({
  title,
  pageTo,
  children,
}: {
  readonly title: string;
  /** The settings page, such as `/settings/feishu`. */
  readonly pageTo: string;
  /** The settings page, rendered `inDrawer`. */
  readonly children: ReactNode;
}): ReactElement {
  return (
    <RouteDrawer className='sm:max-w-4xl' title={title} pageTo={pageTo} asPage>
      {children}
    </RouteDrawer>
  );
}
