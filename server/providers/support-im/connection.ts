import type {
  ConnectionInput,
  ConnectionRecord,
} from '@nocobase/app-plugin-connections/server';
import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import { SupportChannelConnection } from '../../support/channel-connection.js';

type Settings = Omit<ConnectionInput, 'id' | 'platform'>;

/** The account belongs to support's stable connection id, even when its credentials are removed. */
export class ImConnection extends SupportChannelConnection {
  async ensureAccount(
    accounts: UserAdministrationService,
    name: string,
  ): Promise<string> {
    const kept = await this.serviceUserId();
    if (kept) return kept;
    const { id } = await accounts.createServiceAccount({ name });
    await this.setServiceUserId(id);
    return id;
  }

  async saveConnection(
    existing: ConnectionRecord | undefined,
    values: Settings,
    initialSecrets: ConnectionInput['secrets'],
  ) {
    const connections = this.connections();
    if (existing) await connections.update(this.connectionId, values);
    else
      await connections.create({
        ...values,
        id: this.connectionId,
        platform: this.platform,
        secrets: initialSecrets,
      });
  }

  protected async connectDemo(
    input: { serviceUserId: string; botName: string },
    settings: Settings,
    prepare?: () => void,
  ) {
    if (!this.canSeal || (await this.record())) return null;
    if ((await this.serviceUserId()) !== input.serviceUserId) return null;
    prepare?.();
    await this.saveConnection(
      undefined,
      { name: input.botName, enabled: true, ...settings },
      settings.secrets,
    );
    await this.connections().test(this.connectionId);
    return this.connectionId;
  }
}
