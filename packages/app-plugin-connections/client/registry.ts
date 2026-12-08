import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';
import type { ComponentType } from 'react';

import type { ConnectionView } from './types.js';

/** A translation key in a namespace, such as the platform plugin's package name. */
export interface ConnectionFormTitle {
  readonly key: string;
  readonly ns: string;
}

/** Secret fields to set: a field left out keeps its value, `null` clears it. */
export type ConnectionSecretsDraft = Readonly<Record<string, string | null>>;

/**
 * What the Connections page hands a platform's form. The page owns the name, the enabled switch, saving and testing;
 * the form edits only the platform's `settings` and secret fields, and reports each change.
 */
export interface ConnectionFormProps {
  readonly mode: 'create' | 'edit';
  /** The saved connection when editing. */
  readonly connection: ConnectionView | null;
  readonly settings: Readonly<Record<string, unknown>>;
  readonly onSettingsChange: (
    settings: Readonly<Record<string, unknown>>,
  ) => void;
  /** The secret values typed so far; empty until the person types one. Saved values are never sent to the browser. */
  readonly secrets: ConnectionSecretsDraft;
  readonly onSecretsChange: (secrets: ConnectionSecretsDraft) => void;
  /** The secret fields that hold a saved value. */
  readonly secretsSet: readonly string[];
  /**
   * The capabilities switched on in the form, saved or not, so the form can tailor its setup steps (the permissions a
   * token needs, the events a webhook sends) to them. Empty for a platform that declares none.
   */
  readonly capabilities: readonly string[];
  /** Field errors the server answered, keyed by field path such as `settings.team`. */
  readonly errors: Readonly<Record<string, string>>;
  readonly disabled: boolean;
}

/** What a platform plugin registers so its connections can be created and edited on the Connections page. */
export interface ConnectionFormDefinition {
  /** The platform id its server side registers, such as `discord`. */
  readonly id: string;
  readonly title: ConnectionFormTitle;
  readonly description?: ConnectionFormTitle;
  readonly icon?: ComponentType<{ readonly className?: string }>;
  readonly Form: ComponentType<ConnectionFormProps>;
  /** Settings a new connection starts from. */
  readonly defaultSettings?: Readonly<Record<string, unknown>>;
  /**
   * What the application does with a connection to this platform, shown as tags on its card: `messaging` (two-way
   * chat), `issues` (following issues), `pullRequests` (following pull requests), `code` (reading a repository) and
   * `notifications` (posting notifications) are named by this plugin; any other id shows as written.
   */
  readonly purposes?: readonly string[];
  /**
   * The platform's own name for a purpose, where it calls the thing otherwise, such as Jira's work items for `issues`:
   * used on its card's tags, its capability switches and its messages in place of this plugin's name.
   */
  readonly purposeTitles?: Readonly<Record<string, ConnectionFormTitle>>;
  /**
   * One line for each capability the platform's server side declares, shown under its switch: what switching it on
   * lets the application do. Its title is the purpose's.
   */
  readonly capabilityDescriptions?: Readonly<
    Record<string, ConnectionFormTitle>
  >;
  /**
   * What the identity a test reads is called on the connection's card and page, such as Bot for a chat platform whose
   * connection signs in as a bot. Account without one.
   */
  readonly account?: ConnectionFormTitle;
  /**
   * The identity line on the connection's card and page, after the Account label: who the credentials sign in as and
   * where, such as a bot and how many servers it is in, or an account and its site. Read from the identity the last
   * test kept and from the settings; null when there is nothing to show yet. `t` translates in this platform's
   * namespace, its title's. Without it the page picks a name and a workspace from the identity.
   */
  readonly describeIdentity?: (
    connection: ConnectionView,
    t: (key: string, options?: Record<string, unknown>) => string,
  ) => string | null;
  /**
   * Whether a connection's page has a Runs card; on without one. Off for a platform that has nothing scheduled, such as
   * a chat platform whose messages are pushed to it, so that its only runs would be the tests its connection card
   * already shows the last of.
   */
  readonly runs?: boolean;
  /**
   * Whether the form places the Webhook section itself, with `ConnectionWebhookSection` and the secrets the webhook is
   * signed or verified with inside it. The page then shows no Webhook section of its own below an editor's form; a
   * reader, who sees no form, still sees it.
   */
  readonly webhookInForm?: boolean;
}

export interface ConnectionFormRegistry {
  register(definition: ConnectionFormDefinition): void;
  get(id: string): ConnectionFormDefinition | undefined;
  list(): readonly ConnectionFormDefinition[];
}

export class DefaultConnectionFormRegistry implements ConnectionFormRegistry {
  private readonly forms = new Map<string, ConnectionFormDefinition>();

  public register(definition: ConnectionFormDefinition): void {
    if (this.forms.has(definition.id))
      throw new Error(
        `A connection form for "${definition.id}" is already registered.`,
      );
    this.forms.set(definition.id, definition);
  }

  public get(id: string): ConnectionFormDefinition | undefined {
    return this.forms.get(id);
  }

  public list(): readonly ConnectionFormDefinition[] {
    return [...this.forms.values()];
  }
}

/**
 * The client registry of platform forms. A platform plugin resolves it in its client ServiceProvider's `boot()` and
 * registers its form; this plugin binds it in `register()`, so it is there by then.
 */
export const connectionFormsToken: ServiceToken<ConnectionFormRegistry> =
  createServiceToken<ConnectionFormRegistry>(
    '@nocobase/app-plugin-connections/client/forms',
  );

/** What a connection's tab is given: the connection, and whether the viewer may manage it. */
export interface ConnectionTabProps {
  readonly connection: ConnectionView;
  /** Whether the viewer holds `manage` on the Connections settings item, so may act on what the tab shows. */
  readonly editable: boolean;
  /**
   * Tells the page how many failures the tab shows, such as messages that could not be handled, for its trigger to
   * count; 0 when there are none. Every tab stays mounted, so it can report while another is open.
   */
  readonly onAlerts?: (count: number) => void;
}

/**
 * A tab another plugin adds to a connection's page, between Connection and Runs, such as the messaging plugin's chats.
 * It shows on the page of a platform whose form registers one of its `purposes` (where the platform declares
 * capabilities, while one of them is switched on), ordered as the capability switches are.
 */
export interface ConnectionTabDefinition {
  /** Unique among tabs, such as `messaging.chats`. */
  readonly id: string;
  readonly title: ConnectionFormTitle;
  /** The purposes it serves; it shows for a platform whose form names one of them. */
  readonly purposes: readonly string[];
  readonly Component: ComponentType<ConnectionTabProps>;
}

export interface ConnectionTabRegistry {
  register(definition: ConnectionTabDefinition): void;
  /** The tabs for a platform's form, in the order they were registered. */
  for(
    form: ConnectionFormDefinition | undefined,
  ): readonly ConnectionTabDefinition[];
}

export class DefaultConnectionTabRegistry implements ConnectionTabRegistry {
  private readonly tabs = new Map<string, ConnectionTabDefinition>();

  public register(definition: ConnectionTabDefinition): void {
    if (this.tabs.has(definition.id))
      throw new Error(
        `A connection tab "${definition.id}" is already registered.`,
      );
    this.tabs.set(definition.id, definition);
  }

  public for(
    form: ConnectionFormDefinition | undefined,
  ): readonly ConnectionTabDefinition[] {
    const purposes = new Set(form?.purposes ?? []);
    return [...this.tabs.values()].filter((tab) =>
      tab.purposes.some((purpose) => purposes.has(purpose)),
    );
  }
}

/**
 * The client registry of tabs other plugins add to a connection's page. A plugin resolves it in its client
 * ServiceProvider's `boot()`; this plugin binds it in `register()`, so it is there by then.
 */
export const connectionTabsToken: ServiceToken<ConnectionTabRegistry> =
  createServiceToken<ConnectionTabRegistry>(
    '@nocobase/app-plugin-connections/client/tabs',
  );
