import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import {
  knowledgeAccessToken,
  type KnowledgeAccessResolver,
} from '@nocobase/app-plugin-knowledge/server/tokens';
import type { Application } from '@nocobase/app-server/application';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

import {
  EXTERNAL_SPACE,
  HELP_CENTER_READER,
  HELP_SPACE,
  INTERNAL_SPACE,
} from '../support/knowledge-spaces.js';
import { readerAuthorization } from '../support/reader-authorization.js';
import { userNames } from '../support/tickets.js';

const NONE = { read: false, propose: false, edit: false, manage: false };

/** Binds the knowledge base's spaces and who may do what in them, from the roles' `kb.knowledge` grants. */
export default class SupportKnowledgeProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-knowledge';

  override register(): void {
    this.app.container.singleton(knowledgeAccessToken, () => this.resolver());
  }

  private resolver(): KnowledgeAccessResolver {
    const { container } = this.app;
    const known = (scope: string) =>
      scope === HELP_SPACE.scope ||
      scope === INTERNAL_SPACE.scope ||
      scope === EXTERNAL_SPACE.scope;
    return {
      space: (space) =>
        known(space.scope) ? { scope: space.scope, scopeId: '' } : null,
      inherits: () => [],
      title: (space) =>
        Promise.resolve(
          space.scope === HELP_SPACE.scope
            ? 'Help center'
            : space.scope === INTERNAL_SPACE.scope
              ? 'Internal'
              : space.scope === EXTERNAL_SPACE.scope
                ? 'External documents'
                : null,
        ),
      names: async (refs) => {
        const people = await userNames(
          container.resolve(databaseManagerToken).connection(),
          refs.filter((ref) => ref.kind === 'user').map((ref) => ref.id),
        );
        return new Map(
          [...people].map(([id, person]) => [`user:${id}`, person.name]),
        );
      },
      forReader: (reader) => {
        // With what the reader's teams bring, as on their own pages: a run reading as them reads what they can.
        let scope: ReturnType<typeof readerAuthorization> | undefined;
        const holds = async (action: string) => {
          scope ??= readerAuthorization(
            container.resolve(authorizationToken),
            reader.userId,
          );
          return (await scope).can({
            resource: { type: 'kb', id: 'kb.knowledge' },
            action: `${action}.all`,
          });
        };
        return {
          access: async (space) => {
            const help = space.scope === HELP_SPACE.scope;
            // Public pages of other websites: what customer-facing agents may answer from, like the help space. Only
            // their sync writes there, as whoever saved the source; nobody proposes or manages them by hand.
            if (space.scope === EXTERNAL_SPACE.scope) {
              if (reader.userId === HELP_CENTER_READER.userId)
                return { ...NONE, read: true };
              const [read, edit] = await Promise.all([
                holds('read'),
                holds('edit'),
              ]);
              return { ...NONE, read, edit };
            }
            if (reader.userId === HELP_CENTER_READER.userId)
              return { ...NONE, read: help };
            const [read, propose, edit, manage] = await Promise.all([
              holds('read'),
              holds('propose'),
              holds('edit'),
              holds('manage'),
            ]);
            return { read: read || help, propose, edit, manage };
          },
        };
      },
    };
  }
}
