import type { useTranslation } from '@nocobase/i18n/client';

import type { Entry, EntryRefs } from './types.js';

type Translate = ReturnType<typeof useTranslation>['t'];

/** Who a timeline entry is by, as the ticket's timeline and the inbox name them. */
export function entryActorName(
  entry: Entry,
  refs: EntryRefs,
  contactName: string,
  t: Translate,
): string {
  const known =
    entry.actor?.name ??
    (entry.actorId ? refs.users[entry.actorId]?.name : undefined);
  if (known) return known;
  switch (entry.actorType) {
    case 'system':
      return t('tickets.timeline.system');
    case 'agent':
      // Named by what did it, the capability as Agent settings names it, where that says more than "Agent".
      return t(`tickets.timeline.agents.${entry.agentCapability ?? ''}`, {
        defaultValue: t('tickets.timeline.agent'),
      });
    case 'customer':
      // A customer's message that came in by mail has no account behind it: it is the ticket's contact's.
      return contactName;
    default:
      return t('tickets.timeline.someone');
  }
}
