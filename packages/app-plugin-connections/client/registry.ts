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
