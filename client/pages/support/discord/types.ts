// The shape the Discord connection endpoint answers (server/routes/support/discord.ts).

export interface DiscordApp {
  readonly configured: boolean;
  readonly enabled: boolean;
  readonly botName: string | null;
  readonly staffRoleIds: readonly string[];
  readonly inviteUrl: string | null;
  readonly connection: {
    readonly state: 'off' | 'connecting' | 'connected' | 'error';
    readonly error: string | null;
  };
}
