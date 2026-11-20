import {
  infoCategory,
  type InboxRegistry,
} from '#extensions/nocobase-inbox/registry';

import { supportRenderers } from './renderers/index.js';

/**
 * The inbox's contributors: one category, the notifications, with a renderer per type the support feature sends. An
 * approval waiting on its approver is one of them (`approvalRequested`), decided on its own page, so the inbox has
 * neither a feed nor a category that waits, and the block draws no To do view.
 */
export const supportInboxRegistry: InboxRegistry = {
  renderers: supportRenderers,
  feeds: [],
  categories: [infoCategory],
};
