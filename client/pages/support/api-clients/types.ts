// The shapes the API access endpoints answer (server/routes/support/api-clients.ts).

import type { CompanySummary } from '../types.js';

export const WEBHOOK_EVENTS = [
  'ticket.created',
  'ticket.statusChanged',
  'message.created',
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export interface ApiClientWebhook {
  readonly url: string;
  readonly events: readonly WebhookEvent[];
  readonly enabled: boolean;
  readonly lastDelivery: {
    readonly state: string;
    readonly at: string;
    readonly error: string | null;
  } | null;
}

export interface WebhookDelivery {
  readonly id: string;
  readonly event: string;
  readonly state:
    'pending' | 'delivering' | 'delivered' | 'failed' | 'cancelled';
  readonly ticketId: string | null;
  readonly attempts: number;
  readonly nextAttemptAt: string | null;
  readonly statusCode: number | null;
  readonly error: string | null;
  readonly createdAt: string;
  readonly deliveredAt: string | null;
}

export interface ApiClient {
  readonly id: string;
  readonly name: string;
  readonly company: Pick<CompanySummary, 'id' | 'name' | 'logo'>;
  readonly keyStart: string | null;
  readonly lastUsedAt: string | null;
  readonly createdAt: string;
  readonly revokedAt: string | null;
  readonly webhook: ApiClientWebhook | null;
  /** The latest request of this access the API refused; never what was sent. */
  readonly lastRefusal: {
    readonly at: string;
    readonly operation: string;
    readonly status: number;
    readonly reason: string;
    readonly field: string | null;
  } | null;
}

export interface IssuedApiClient {
  readonly client: ApiClient;
  /** The key, this once; null when a repeated request found the access already created. */
  readonly secret: string | null;
}

export interface ApiClientsOutletContext {
  /** Refreshes the list in the background. */
  readonly reload: () => void;
  /** Shows a key just issued, the one time it can be read. */
  readonly showSecret: (issued: IssuedApiClient) => void;
  /** The list as last read, for the page over it; undefined until it has loaded. */
  readonly clients: readonly ApiClient[] | undefined;
}
