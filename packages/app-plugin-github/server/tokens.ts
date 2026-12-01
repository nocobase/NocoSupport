import type { IssueTracker } from '@nocobase/app-plugin-issue-tracking/server';
import type { DatabaseConnection } from '@nocobase/db';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type {
  GithubGateway,
  GithubGatewayOptions,
  GithubRef,
} from './gateway.js';

/** What a gateway is made for: a saved connection's token, or one being checked before it is saved. */
export interface GithubGatewayInput {
  /** The connection's id; null for a token not saved yet. */
  readonly connectionId: string | null;
  readonly token: string;
  /** The transaction the caller is in, for a gateway that reads through it. */
  readonly transaction?: DatabaseConnection;
  /** Counting or limiting requests, as an agent's reader does. */
  readonly options?: GithubGatewayOptions;
}

/**
 * What the business that uses GitHub adds, through `githubToken.use()`. Every member is optional; the plugin works
 * without any.
 */
export interface GithubBusiness {
  /**
   * A gateway to use in place of GitHub's own for this token, such as a demonstration that never reaches GitHub.
   * Answer `undefined` for the real one.
   */
  gateway?(input: GithubGatewayInput): GithubGateway | undefined;
  /**
   * A signed delivery reached the connection's webhook, at most once a minute per connection: for a settings page to say
   * the webhook works.
   */
  delivery?(connectionId: string): Promise<void>;
}

export interface GithubService {
  /** The REST API's address, as configured. */
  readonly apiUrl: string;
  /** Where GitHub's pages are, as configured, to tell its links from any other. */
  readonly webUrl: string;
  /** The gateway for a token, as the business's `gateway` hook or GitHub's own. */
  gatewayFor(input: GithubGatewayInput): GithubGateway;
  /**
   * The read client of a saved, enabled connection, for an agent's reading (searches, discussions, releases, code).
   * Throws `GithubApiError` `GITHUB_NOT_CONNECTED` without one.
   */
  client(
    connectionId: string,
    options?: GithubGatewayOptions,
  ): Promise<GithubGateway>;
  /** Who a token is, checked with GitHub before it is saved. Throws `GithubApiError`. */
  inspect(token: string): Promise<{ readonly login: string }>;
  /** The issue tracker this plugin registers. */
  readonly tracker: IssueTracker<GithubRef>;
  /** Adds what the business supplies; a later call replaces the hooks it names. */
  use(business: GithubBusiness): void;
  readonly business: GithubBusiness;
}

export const githubToken: ServiceToken<GithubService> =
  createServiceToken<GithubService>('@nocobase/app-plugin-github/service');
