// The shape the Slack connection endpoint answers (server/routes/support/slack.ts).

export interface SlackApp {
  readonly configured: boolean;
  readonly enabled: boolean;
  readonly botName: string | null;
  readonly teamName: string | null;
  readonly connection: {
    readonly state: 'off' | 'connecting' | 'connected' | 'error';
    readonly error: string | null;
  };
}
