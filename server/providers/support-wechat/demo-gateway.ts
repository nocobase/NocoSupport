import { randomUUID } from 'node:crypto';

import {
  WechatApiError,
  WechatGateway,
  type WechatAccount,
  type WechatMessage,
} from '@nocobase/app-plugin-wechat/server';

// The demo's WeCom customer service: its secret is sealed like a real one but never sent to WeCom, and its gateway
// answers every call locally (`wechatToken.use({ gateway })` in `server/providers/support-wechat.ts`).

/** A made-up enterprise and its one customer service account. */
export const DEMO_WECHAT_CORP_ID = 'wwdemoperchwood0001';
export const DEMO_WECHAT_SECRET = 'perchwood-demo-wechat-secret';
export const DEMO_WECHAT_KF_ID = 'wkdemoPerchwoodSupport01';

/** Signs in, lists the account, fetches nothing and accepts sends locally, without a WeCom request. */
export class DemoWechatGateway extends WechatGateway {
  constructor(private readonly accountName: string) {
    super({ corpId: DEMO_WECHAT_CORP_ID, appSecret: DEMO_WECHAT_SECRET });
  }

  override signIn(): Promise<string> {
    return Promise.resolve('perchwood-demo-wechat-token');
  }
  override accounts(): Promise<WechatAccount[]> {
    return Promise.resolve([
      { openKfId: DEMO_WECHAT_KF_ID, name: this.accountName },
    ]);
  }
  override contactLink(openKfId: string): Promise<string> {
    return Promise.resolve(
      `https://perchwood.demo.example/wechat/kf/${encodeURIComponent(openKfId)}`,
    );
  }
  override sync(input: { readonly cursor?: string }): Promise<{
    messages: readonly WechatMessage[];
    nextCursor: string;
    hasMore: boolean;
  }> {
    return Promise.resolve({
      messages: [],
      nextCursor: input.cursor ?? '',
      hasMore: false,
    });
  }
  override send(): Promise<string> {
    return Promise.resolve(demoWechatMessageId());
  }
  override upload(): Promise<string> {
    return Promise.resolve(`demo-media-${randomUUID()}`);
  }
  override sendMedia(): Promise<string> {
    return Promise.resolve(demoWechatMessageId());
  }
  override customerName(): Promise<string | null> {
    return Promise.resolve(null);
  }
  override media(): ReturnType<WechatGateway['media']> {
    return Promise.reject(
      new WechatApiError('DEMO_NOT_AVAILABLE', 'The demo holds no files.'),
    );
  }
}

/** A message id in WeCom's shape: letters and digits, distinct each time. */
export function demoWechatMessageId(): string {
  return randomUUID().replaceAll('-', '').slice(0, 24);
}
