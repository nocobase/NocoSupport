import type { IssueTracker } from '@nocobase/app-plugin-issue-tracking/server';
import type { DatabaseConnection } from '@nocobase/db';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type {
  StudioClient,
  StudioCredential,
  StudioMember,
  StudioRef,
} from './gateway.js';

/** What a client is made for: a saved connection's credential, or one being checked before it is saved. */
export interface StudioClientInput {
  /** The connection's id; null for a credential not saved yet. */
  readonly connectionId: string | null;
  readonly credential: StudioCredential;
  /** The transaction the caller is in, for a client that reads through it. */
  readonly transaction?: DatabaseConnection;
}

/**
 * What the business that uses NocoBase Studio adds, through `studioToken.use()`. Every member is optional; the plugin
 * works without any.
 */
export interface StudioBusiness {
  /**
   * A client to use in place of Studio's own for this credential, such as a demonstration that never reaches a
   * server. Answer `undefined` for the real one.
   */
  gateway?(input: StudioClientInput): StudioClient | undefined;
}

export interface StudioService {
  /** The client for a credential, as the business's `gateway` hook or Studio's own. */
  gatewayFor(input: StudioClientInput): StudioClient;
  /** Who an API key is, checked with the server before it is saved. Throws `StudioApiError`. */
  inspect(credential: StudioCredential): Promise<{ readonly login: string }>;
  /**
   * Studio's people for a saved, enabled connection, kept for five minutes: for a settings page's default owner. Throws
   * `StudioApiError` `STUDIO_NOT_CONNECTED` without one.
   */
  members(connectionId: string): Promise<readonly StudioMember[]>;
  /** Studio's people for a credential not saved yet, kept likewise. */
  membersFor(credential: StudioCredential): Promise<readonly StudioMember[]>;
  /** The issue tracker this plugin registers. */
  readonly tracker: IssueTracker<StudioRef>;
  /** Adds what the business supplies; a later call replaces the hooks it names. */
  use(business: StudioBusiness): void;
  readonly business: StudioBusiness;
}

export const studioToken: ServiceToken<StudioService> =
  createServiceToken<StudioService>(
    '@nocobase/app-plugin-nocobase-studio/service',
  );
