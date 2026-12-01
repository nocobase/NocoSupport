import { connectionsToken } from '@nocobase/app-plugin-connections/server';
import { issueTrackingToken } from '@nocobase/app-plugin-issue-tracking/server';
import { databaseManagerToken } from '@nocobase/db';

type App = { readonly container: any };

/**
 * One pass of the issue-tracking schedule over a connection, with every link on it due and the connection's backoff
 * from an earlier failure set aside, as the schedule finds it minutes later.
 */
export async function syncNow(app: App, connectionId: string): Promise<void> {
  const root = app.container.resolve(databaseManagerToken).connection();
  await root.query
    .updateTable('issueLinks')
    .set({ syncedAt: new Date(Date.now() - 60 * 60_000) })
    .where('connectionId', '=', connectionId)
    .execute();
  await root.query
    .updateTable('connections')
    .set({ pausedUntil: null })
    .where('id', '=', connectionId)
    .execute();
  await app.container.resolve(issueTrackingToken).sync(connectionId);
}

/** Handles what the connections' webhook inbox keeps at once, as its job would within seconds. */
export async function drainInbox(app: App): Promise<void> {
  await (
    app.container.resolve(connectionsToken) as { drain(): Promise<unknown> }
  ).drain();
}
