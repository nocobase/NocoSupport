import type { DatabaseConnection } from '@nocobase/db';

import { readSetting, saveSetting, type SaveOutcome } from '../settings.js';
import { demoAgentBackground } from './content/agent-background/index.js';

/** Fill only an empty value; whitespace and all other settings belong to the administrator. */
export async function importAgentBackground(
  connection: DatabaseConnection,
  language: keyof typeof demoAgentBackground,
  actorId: string,
): Promise<SaveOutcome | 'unchanged'> {
  const current = await readSetting(connection, 'agent');
  if (current.values.background !== '') return 'unchanged';
  return saveSetting(
    connection,
    'agent',
    { ...current.values, background: demoAgentBackground[language] },
    current.version,
    actorId,
  );
}

/** Exact comparison in either language preserves even a one-character edit. */
export async function clearAgentBackground(
  connection: DatabaseConnection,
  actorId: string,
): Promise<SaveOutcome | 'unchanged'> {
  const current = await readSetting(connection, 'agent');
  if (
    !Object.values(demoAgentBackground).some(
      (text) => text === current.values.background,
    )
  )
    return 'unchanged';
  return saveSetting(
    connection,
    'agent',
    { ...current.values, background: '' },
    current.version,
    actorId,
  );
}
