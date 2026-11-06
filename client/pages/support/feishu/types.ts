// The shapes the Feishu endpoints answer (server/routes/support/feishu.ts).

export interface FeishuApp {
  readonly configured: boolean;
  readonly appId: string | null;
  readonly domain: 'feishu' | 'lark';
  readonly enabled: boolean;
  readonly botName: string | null;
  readonly connection: {
    readonly state: 'off' | 'connecting' | 'connected' | 'error';
    readonly error: string | null;
  };
}
