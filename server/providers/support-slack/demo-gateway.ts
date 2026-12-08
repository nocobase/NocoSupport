import {
  SlackApiError,
  SlackGateway,
  type SlackChannelSummary,
  type SlackConnectionCallbacks,
} from '@nocobase/app-plugin-slack/server';

/** Sealed like real tokens, but never sent to Slack. */
export const DEMO_SLACK_BOT_TOKEN = 'nocobase-demo-slack-bot';
export const DEMO_SLACK_APP_TOKEN = 'nocobase-demo-slack-app';
export const DEMO_SLACK_BOT_ID = 'UDEMOSUPPORT';
export const DEMO_SLACK_TEAM_ID = 'TDEMOSUPPORT';
/** The channel the demo bot says it is in when its connection is tested. */
export const DEMO_SLACK_CHANNEL_ID = 'CDEMOSUPPORT';

/** Slack's demo accepts sends and opens immediately, without a network connection or incoming events. */
export class DemoSlackGateway extends SlackGateway {
  constructor(
    private readonly botName: string,
    private readonly teamName: string,
  ) {
    super(
      { botToken: DEMO_SLACK_BOT_TOKEN, appToken: DEMO_SLACK_APP_TOKEN },
      undefined,
    );
  }

  override bot() {
    return Promise.resolve({
      userId: DEMO_SLACK_BOT_ID,
      name: this.botName,
      teamId: DEMO_SLACK_TEAM_ID,
      teamName: this.teamName,
    });
  }

  override channels(): Promise<SlackChannelSummary[]> {
    return Promise.resolve([
      { id: DEMO_SLACK_CHANNEL_ID, name: 'support', private: false },
    ]);
  }
  override checkAppToken(): Promise<void> {
    return Promise.resolve();
  }
  override channel() {
    return Promise.resolve({ name: null, external: false });
  }
  override userName(): Promise<string | null> {
    return Promise.resolve(null);
  }
  override post(): Promise<string> {
    return Promise.resolve(demoSlackTimestamp());
  }
  // The demo's ticket push posts here too, and goes nowhere.
  override notify(): Promise<string> {
    return Promise.resolve(demoSlackTimestamp());
  }
  override upload(): Promise<void> {
    return Promise.resolve();
  }
  override download(): ReturnType<SlackGateway['download']> {
    return Promise.reject(
      new SlackApiError(
        'DEMO_NOT_AVAILABLE',
        'The demo holds no files in Slack.',
      ),
    );
  }
  override connect(callbacks: SlackConnectionCallbacks): () => void {
    queueMicrotask(callbacks.onReady);
    return () => undefined;
  }
}

let lastTimestamp = 0;
/** Distinct even when a synchronous import writes several messages in the same millisecond. */
export function demoSlackTimestamp(): string {
  lastTimestamp = Math.max(Date.now() * 1000, lastTimestamp + 1);
  return `${Math.floor(lastTimestamp / 1_000_000)}.${String(lastTimestamp % 1_000_000).padStart(6, '0')}`;
}
