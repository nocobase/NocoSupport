import type { DatabaseConnection } from '@nocobase/db';

import { readSetting, saveSetting, type SaveOutcome } from '../settings.js';
import { demoAgentBackground } from './content/agent-background/index.js';

/** The name the demo gives the replies the agent sends directly, on the timeline (Agent settings, Sender name). */
export const DEMO_AGENT_NAME = 'Noco';

/**
 * Fills the demo's Agent settings, each only where it is empty: the background, and the sender name. Whitespace and
 * every other setting belong to the administrator. One save, recorded as one version.
 */
export async function importAgentBackground(
  connection: DatabaseConnection,
  language: keyof typeof demoAgentBackground,
  actorId: string,
): Promise<SaveOutcome | 'unchanged'> {
  const current = await readSetting(connection, 'agent');
  const values = { ...current.values };
  if (values.background === '')
    values.background = demoAgentBackground[language];
  if (values.customerAgentName === '')
    values.customerAgentName = DEMO_AGENT_NAME;
  if (
    values.background === current.values.background &&
    values.customerAgentName === current.values.customerAgentName
  )
    return 'unchanged';
  return saveSetting(connection, 'agent', values, current.version, actorId);
}

/** Empties what the demo filled, each only while it is exactly the demo's: even a one-character edit is kept. */
export async function clearAgentBackground(
  connection: DatabaseConnection,
  actorId: string,
): Promise<SaveOutcome | 'unchanged'> {
  const current = await readSetting(connection, 'agent');
  const values = { ...current.values };
  if (
    Object.values(demoAgentBackground).some(
      (text) => text === values.background,
    )
  )
    values.background = '';
  if (values.customerAgentName === DEMO_AGENT_NAME)
    values.customerAgentName = '';
  if (
    values.background === current.values.background &&
    values.customerAgentName === current.values.customerAgentName
  )
    return 'unchanged';
  return saveSetting(connection, 'agent', values, current.version, actorId);
}
