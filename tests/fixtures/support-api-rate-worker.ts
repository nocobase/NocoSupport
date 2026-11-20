import { once } from 'node:events';

import { createDatabaseManager } from '@nocobase/db';
import { sqlite } from '@nocobase/db-sqlite';

import { take } from '../../server/support/api-limits.js';

export type RateWindowAttempt = {
  scope: string;
  limit: number;
  now: number;
};

export type RateWindowDecision = Awaited<ReturnType<typeof take>>;

const filename = process.argv[2];
const send = process.send?.bind(process);
if (!filename || !send) throw new Error('Expected a SQLite file and IPC');

const database = createDatabaseManager({
  connections: { main: sqlite({ filename }) },
});
try {
  const connection = await database.connect();
  const start = once(process, 'message');
  send('ready');
  const [{ scope, limit, now }] = (await start) as [RateWindowAttempt];
  const decisions = await Promise.all(
    Array.from({ length: limit }, () =>
      take(connection, scope, 'write', limit, now),
    ),
  );
  send(decisions);
} finally {
  await database.destroy();
  process.disconnect?.();
}
