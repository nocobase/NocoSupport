import {
  connectionPlatformsToken,
  connectionsToken,
} from '@nocobase/app-plugin-connections/server';
import type { Application } from '@nocobase/app-server/application';
import { databaseManagerToken } from '@nocobase/db';

// Hands the connections inbox's pending events to their platforms at once, as its drain job would within seconds, so a
// test can deliver a webhook and look at what it did. Marks each handled; a failure is thrown to the test.

const headersOf = (value: unknown): Record<string, string> =>
  typeof value === 'string'
    ? (JSON.parse(value) as Record<string, string>)
    : ((value ?? {}) as Record<string, string>);

export async function drainConnectionWebhooks(app: {
  readonly container: Application['container'];
}): Promise<number> {
  const db = app.container.resolve(databaseManagerToken).connection();
  const platforms = app.container.resolve(connectionPlatformsToken);
  const connections = app.container.resolve(connectionsToken);
  const due = await db.query
    .selectFrom('connectionWebhookEvents')
    .selectAll()
    .where('state', '=', 'pending')
    .orderBy('receivedAt')
    .execute();
  for (const row of due) {
    const connection = await connections.open(String(row.connectionId));
    if (!connection?.enabled) continue;
    await platforms.get(connection.platform)?.webhook?.handle(
      {
        id: String(row.id),
        connectionId: connection.id,
        externalId: typeof row.externalId === 'string' ? row.externalId : null,
        headers: headersOf(row.headers),
        body: String(row.body),
        attempts: 1,
        receivedAt: new Date(),
      },
      connection,
    );
    await db.query
      .updateTable('connectionWebhookEvents')
      .set({ state: 'handled', attempts: 1, handledAt: new Date() })
      .where('id', '=', String(row.id))
      .execute();
  }
  return due.length;
}
