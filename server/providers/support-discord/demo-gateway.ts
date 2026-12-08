import {
  DiscordApiError,
  DiscordGateway,
  type DiscordConnectionCallbacks,
} from '@nocobase/app-plugin-discord/server';

/** Sealed like a real token, but never sent to Discord. */
export const DEMO_DISCORD_TOKEN = 'nocobase-demo-discord-bot';
export const DEMO_DISCORD_BOT_ID = '100000000000000001';
export const DEMO_DISCORD_STAFF_ROLE_ID = '100000000000000002';
export const DEMO_DISCORD_SERVER_ID = '100000000000000003';

/** Accepts sends and connects locally, without a Discord Gateway or REST request. */
export class DemoDiscordGateway extends DiscordGateway {
  constructor(private readonly botName: string) {
    super(DEMO_DISCORD_TOKEN, undefined);
  }

  override bot() {
    return Promise.resolve({
      userId: DEMO_DISCORD_BOT_ID,
      applicationId: DEMO_DISCORD_BOT_ID,
      name: this.botName,
      readsMessages: true,
    });
  }
  override servers() {
    return Promise.resolve([
      { id: DEMO_DISCORD_SERVER_ID, name: 'Perchwood Community', icon: null },
    ]);
  }
  override channel() {
    return Promise.resolve({ name: null, guildId: null, threadOf: null });
  }
  override guildName(): Promise<string | null> {
    return Promise.resolve(null);
  }
  override userName(): Promise<string | null> {
    return Promise.resolve(null);
  }
  override startThread(): Promise<void> {
    return Promise.resolve();
  }
  override post(): Promise<string> {
    return Promise.resolve(demoDiscordId());
  }
  override download(): Promise<Uint8Array> {
    return Promise.reject(
      new DiscordApiError(
        'DEMO_NOT_AVAILABLE',
        'The demo holds no files in Discord.',
      ),
    );
  }
  override connect(callbacks: DiscordConnectionCallbacks): () => void {
    queueMicrotask(callbacks.onReady);
    return () => undefined;
  }
}

let sequence = 100000000000000010n;
/** Distinct decimal ids in Discord's shape, reserved for this local story. */
export function demoDiscordId(): string {
  return String(sequence++);
}
