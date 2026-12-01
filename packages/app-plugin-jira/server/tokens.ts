import type { IssueTracker } from '@nocobase/app-plugin-issue-tracking/server';
import type { DatabaseConnection } from '@nocobase/db';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { JiraClient, JiraCredential, JiraRef } from './gateway.js';

/** What a client is made for: a saved connection's credential, or one being checked before it is saved. */
export interface JiraGatewayInput {
  /** The connection's id; null for a credential not saved yet. */
  readonly connectionId: string | null;
  readonly credential: JiraCredential;
  /** The transaction the caller is in, for a client that reads through it. */
  readonly transaction?: DatabaseConnection;
}

/**
 * What the business that uses Jira adds, through `jiraToken.use()`. Every member is optional; the plugin works without
 * any.
 */
export interface JiraBusiness {
  /**
   * A client to use in place of Jira's own for this credential, such as a demonstration that never reaches Jira. Answer
   * `undefined` for the real one.
   */
  gateway?(input: JiraGatewayInput): JiraClient | undefined;
  /**
   * A signed delivery reached the connection's webhook, at most once a minute per connection: for a settings page to say
   * the webhook works.
   */
  delivery?(connectionId: string): Promise<void>;
}

export interface JiraService {
  /** The client for a credential, as the business's `gateway` hook or Jira's own. */
  gatewayFor(input: JiraGatewayInput): JiraClient;
  /** Who a credential is, checked with Jira before it is saved. Throws `JiraApiError`. */
  inspect(credential: JiraCredential): Promise<{ readonly login: string }>;
  /** The issue tracker this plugin registers. */
  readonly tracker: IssueTracker<JiraRef>;
  /** Adds what the business supplies; a later call replaces the hooks it names. */
  use(business: JiraBusiness): void;
  readonly business: JiraBusiness;
}

export const jiraToken: ServiceToken<JiraService> =
  createServiceToken<JiraService>('@nocobase/app-plugin-jira/service');
