import { randomUUID } from 'node:crypto';

import {
  FeishuApiError,
  type FeishuConnectionCallbacks,
  FeishuGateway,
  type FeishuGroup,
} from '@nocobase/app-plugin-feishu/server';

/**
 * The demo dataset's connection: its secret is this placeholder, sealed as any other, and a gateway opened with it is
 * `DemoFeishuGateway`, which never reaches Feishu. No secret Feishu issues looks like it.
 */
export const DEMO_FEISHU_SECRET = 'nocobase-demo-secret';
/** The made-up app the demo connection says it is. */
export const DEMO_FEISHU_APP_ID = 'cli_nocobase_demo';
/** Its bot, as Feishu would name it to the groups. */
export const DEMO_FEISHU_BOT_OPEN_ID = 'ou_nocobase_demo_bot';
/** The group the demo bot says it is in when its connection is tested. */
export const DEMO_FEISHU_GROUP_ID = 'oc_nocobase_demo_group';

/** What Feishu would answer for a group the demo made up; nothing is ever downloaded from one. */
const NOT_IN_DEMO = 'DEMO_NOT_AVAILABLE';

/**
 * Feishu as the demo plays it, as the demo mailbox records its mail as sent: its connection is up as soon as it opens,
 * and takes no events; what is sent is accepted under a made-up message id; a group is a topic group whose name and
 * members it does not know, so the group keeps the name the dataset gave it.
 */
export class DemoFeishuGateway extends FeishuGateway {
  constructor(private readonly botName: string) {
    super(
      {
        appId: DEMO_FEISHU_APP_ID,
        appSecret: DEMO_FEISHU_SECRET,
        domain: 'feishu',
      },
      undefined,
    );
  }

  override bot(): Promise<{ openId: string; name: string }> {
    return Promise.resolve({
      openId: DEMO_FEISHU_BOT_OPEN_ID,
      name: this.botName,
    });
  }

  override groups(): Promise<FeishuGroup[]> {
    return Promise.resolve([
      { id: DEMO_FEISHU_GROUP_ID, name: 'Perchwood Support', avatar: null },
    ]);
  }

  override chat(): Promise<{
    name: string | null;
    external: boolean;
    topic: boolean;
  }> {
    return Promise.resolve({ name: null, external: true, topic: true });
  }

  override memberNames(): Promise<ReadonlyMap<string, string>> {
    return Promise.resolve(new Map());
  }

  override reply(): Promise<string> {
    return Promise.resolve(demoMessageId());
  }

  override uploadImage(): Promise<string> {
    return Promise.resolve(`img_demo_${randomUUID()}`);
  }

  override replyPost(): Promise<string> {
    return Promise.resolve(demoMessageId());
  }

  override replyFile(): Promise<string> {
    return Promise.resolve(demoMessageId());
  }

  override resource(): Promise<{
    readonly bytes: Buffer;
    readonly mimeType: string;
  }> {
    return Promise.reject(
      new FeishuApiError(NOT_IN_DEMO, 'The demo holds no files in Feishu.'),
    );
  }

  override connect(callbacks: FeishuConnectionCallbacks): () => void {
    queueMicrotask(callbacks.onReady);
    return () => undefined;
  }
}

/** A message id as the demo's sends are given one: in Feishu's shape, and plainly made up. */
export function demoMessageId(): string {
  return `om_demo_${randomUUID().replaceAll('-', '')}`;
}
