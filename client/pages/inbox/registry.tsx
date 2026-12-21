import {
  defaultInboxCategories,
  type InboxRegistry,
} from '@nocobase/app-plugin-notification-in-app/client';

import { supportRenderers } from './renderers/index.js';

/**
 * The in-app plugin's inbox with a renderer per notification type the support feature sends, in the plugin's own
 * categories: an approval waiting on the viewer is a decision (`source.ts`), everything else information.
 */
export const supportInboxRegistry: InboxRegistry = {
  renderers: supportRenderers,
  feeds: [],
  categories: defaultInboxCategories,
};
