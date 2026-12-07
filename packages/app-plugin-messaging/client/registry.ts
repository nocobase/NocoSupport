import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

/** A translation key in a namespace, such as the platform plugin's package name. */
export interface MessagingTerm {
  readonly key: string;
  readonly ns: string;
}

/** What a platform plugin tells messaging about how its platform names things, so its pages use the same words. */
export interface MessagingPlatformDefinition {
  /** The connection platform id, such as `discord`. */
  readonly platform: string;
  /** What the platform calls a thread, such as Thread on Discord. Messaging's own word when left out. */
  readonly thread?: MessagingTerm;
}

export interface MessagingPlatformRegistry {
  register(definition: MessagingPlatformDefinition): void;
  get(platform: string): MessagingPlatformDefinition | undefined;
}

export class DefaultMessagingPlatformRegistry implements MessagingPlatformRegistry {
  private readonly platforms = new Map<string, MessagingPlatformDefinition>();

  public register(definition: MessagingPlatformDefinition): void {
    if (this.platforms.has(definition.platform))
      throw new Error(
        `A messaging platform "${definition.platform}" is already registered.`,
      );
    this.platforms.set(definition.platform, definition);
  }

  public get(platform: string): MessagingPlatformDefinition | undefined {
    return this.platforms.get(platform);
  }
}

/**
 * The client registry of messaging platforms. A platform plugin resolves it in its client ServiceProvider's `boot()`;
 * this plugin binds it in `register()`, so it is there by then.
 */
export const messagingPlatformsToken: ServiceToken<MessagingPlatformRegistry> =
  createServiceToken<MessagingPlatformRegistry>(
    '@nocobase/app-plugin-messaging/client/platforms',
  );
