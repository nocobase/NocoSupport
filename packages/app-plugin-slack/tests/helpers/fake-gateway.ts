import { SlackApiError, SlackGateway } from '../../server/gateway.js';
import type { SlackGatewayInput } from '../../server/tokens.js';

export const BOT = 'UBOT';
export const OWN_TEAM = 'TOURS';
export const GOOD_BOT = 'xoxb-good';
export const GOOD_APP = 'xapp-good';

/** Slack played in memory: what the channel asks of the gateway, recorded. */
export class FakeSlackGateway extends SlackGateway {
  readonly posted: { channel: string; threadTs: string; text: string }[] = [];
  readonly uploaded: { channel: string; threadTs: string; names: string[] }[] =
    [];
  postError: string | null = null;
  uploadError: string | null = null;
  readonly files = new Map<string, { bytes: string; mimeType: string }>();

  constructor(private readonly input: SlackGatewayInput) {
    super(
      { botToken: input.botToken, appToken: input.appToken },
      'http://127.0.0.1:1/api/',
    );
  }

  override bot() {
    if (this.input.botToken !== GOOD_BOT)
      return Promise.reject(new SlackApiError('invalid_auth', 'invalid_auth'));
    return Promise.resolve({
      userId: BOT,
      name: 'support-bot',
      teamId: OWN_TEAM,
      teamName: 'Our team',
    });
  }

  override channels() {
    return Promise.resolve([
      { id: 'CSUPPORT', name: 'support', private: false },
    ]);
  }

  override checkAppToken(): Promise<void> {
    return this.input.appToken === GOOD_APP
      ? Promise.resolve()
      : Promise.reject(new SlackApiError('invalid_auth', 'invalid_auth'));
  }

  override channel(channel: string) {
    return Promise.resolve({ name: `name-${channel}`, external: true });
  }

  override userName(user: string): Promise<string | null> {
    return Promise.resolve(`name-${user}`);
  }

  override post(input: {
    channel: string;
    threadTs: string;
    text: string;
  }): Promise<string> {
    if (this.postError)
      return Promise.reject(new SlackApiError(this.postError, this.postError));
    this.posted.push(input);
    return Promise.resolve(`${this.posted.length}.000100`);
  }

  override upload(input: {
    channel: string;
    threadTs: string;
    files: readonly { name: string; bytes: Uint8Array }[];
  }): Promise<void> {
    if (this.uploadError)
      return Promise.reject(
        new SlackApiError(this.uploadError, this.uploadError),
      );
    this.uploaded.push({
      channel: input.channel,
      threadTs: input.threadTs,
      names: input.files.map((file) => file.name),
    });
    return Promise.resolve();
  }

  override download(file: {
    id: string;
    url: string | null;
    mimeType: string | null;
    maxBytes?: number;
  }) {
    const found = this.files.get(file.id);
    if (!found)
      return Promise.reject(
        new SlackApiError('file_not_found', 'file_not_found'),
      );
    if (file.maxBytes !== undefined && found.bytes.length > file.maxBytes)
      return Promise.reject(new SlackApiError('FILE_TOO_LARGE', 'too large'));
    return Promise.resolve({
      bytes: Buffer.from(found.bytes),
      mimeType: found.mimeType,
      name: file.url ? null : `${file.id}.bin`,
    });
  }
}
