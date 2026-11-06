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

export interface FeishuGroup {
  readonly id: string;
  readonly chatId: string;
  readonly name: string | null;
  readonly external: boolean;
  readonly company: { readonly id: string; readonly name: string } | null;
  readonly contact: { readonly id: string; readonly name: string } | null;
  readonly locale: 'zh-CN' | 'en-US';
  readonly waiting: number;
  readonly failed: number;
  readonly createdAt: string;
}

export interface FeishuOutletContext {
  readonly reload: () => void;
  readonly groups: readonly FeishuGroup[] | undefined;
}
