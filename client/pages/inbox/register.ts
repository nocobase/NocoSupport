import type { ClientApplication } from '@nocobase/app-client';
import {
  inboxRenderersToken,
  inboxSourcesToken,
} from '@nocobase/app-plugin-notification-in-app/client';

import { supportRenderers } from './renderers/index.js';
import { supportInboxSource } from './source.js';

/**
 * Adds the support feature to the in-app plugin's inbox (its `/inbox` page and header button) through the plugin's two
 * extension lists: a renderer per notification type the server sends (`renderers/`), and the support source (each
 * item's notice, `source.ts`). An application started without the plugin has
 * neither list.
 */
export function registerSupportInbox(
  container: ClientApplication['container'],
): void {
  if (container.has(inboxRenderersToken)) {
    const renderers = container.resolve(inboxRenderersToken);
    for (const renderer of supportRenderers) renderers.register(renderer);
  }
  if (container.has(inboxSourcesToken))
    container.resolve(inboxSourcesToken).register(supportInboxSource);
}
