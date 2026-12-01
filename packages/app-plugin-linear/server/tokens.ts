import type { IssueTracker } from '@nocobase/app-plugin-issue-tracking/server';
import type { DatabaseConnection } from '@nocobase/db';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { LinearClient, LinearRef } from './gateway.js';

/** What a client is made for: a saved connection's API key, or one being checked before it is saved. */
export interface LinearGatewayInput {
  /** The connection's id; null for a key not saved yet. */
  readonly connectionId: string | null;
  readonly token: string;
  /** The transaction the caller is in, for a client that reads through it. */
  readonly transaction?: DatabaseConnection;
}

/**
 * What the business that uses Linear adds, through `linearToken.use()`. Every member is optional; the plugin works
 * without any.
 */
export interface LinearBusiness {
  /**
   * A client to use in place of Linear's own for this key, such as a demonstration that never reaches Linear. Answer
   * `undefined` for the real one.
   */
  gateway?(input: LinearGatewayInput): LinearClient | undefined;
  /**
   * A signed delivery reached the connection's webhook, at most once a minute per connection: for a settings page to say
   * the webhook works.
   */
  delivery?(connectionId: string): Promise<void>;
}

export interface LinearService {
  /** The GraphQL API's address, as configured. */
  readonly apiUrl: string;
  /** Where Linear's pages are, as configured, to tell its links from any other. */
  readonly webUrl: string;
  /** The client for a key, as the business's `gateway` hook or Linear's own. */
  gatewayFor(input: LinearGatewayInput): LinearClient;
  /** Who an API key is, checked with Linear before it is saved. Throws `LinearApiError`. */
  inspect(token: string): Promise<{ readonly login: string }>;
  /** The issue tracker this plugin registers. */
  readonly tracker: IssueTracker<LinearRef>;
  /** Adds what the business supplies; a later call replaces the hooks it names. */
  use(business: LinearBusiness): void;
  readonly business: LinearBusiness;
}

export const linearToken: ServiceToken<LinearService> =
  createServiceToken<LinearService>('@nocobase/app-plugin-linear/service');
