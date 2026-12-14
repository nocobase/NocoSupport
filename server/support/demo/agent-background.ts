import type { DatabaseConnection } from '@nocobase/db';

import { readSetting, saveSetting, type SaveOutcome } from '../settings.js';
import { demoAgentBackground } from './content/agent-background/index.js';
import { legacyDemoAgentBackgrounds } from './content/agent-background/legacy.js';

/** The name the demo gives the replies the agent sends directly, on the timeline (Agent settings, Sender name). */
export const DEMO_AGENT_NAME = 'Perch';

/** The sender name an import made before the vendor was renamed filled in, emptied on removal as the current one is. */
const LEGACY_DEMO_AGENT_NAME = 'Noco';

/**
 * Fills the demo's Agent settings, each only where it is empty: the background, and the sender name. Whitespace and
 * every other setting belong to the administrator, except the working language, which becomes the dataset's: the
 * story's team writes in it, so what its customers write is translated into it and the agents write the team's text in
 * it. Removal leaves the language as it is. One save, recorded as one version.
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
  values.workingLanguage = language;
  if (
    values.background === current.values.background &&
    values.customerAgentName === current.values.customerAgentName &&
    values.workingLanguage === current.values.workingLanguage
  )
    return 'unchanged';
  return saveSetting(connection, 'agent', values, current.version, actorId);
}

/**
 * Turns the agents on at the end of an import, so the story shows its Agent cards and the ticket assistant, when a
 * model is chosen and they are off: never at the start, where the import's own writes would set them working on every
 * ticket. Without a model nothing changes: they do nothing until one is chosen (`agentWorks`). The customer agent, when off,
 * goes on trial, as the story's untaken tickets show it: its drafts wait for a person and nothing goes out by itself.
 * What else is on is left as it is, and removal leaves them as they are.
 */
export async function turnDemoAgentsOn(
  connection: DatabaseConnection,
  actorId: string,
): Promise<SaveOutcome | 'unchanged'> {
  const current = await readSetting(connection, 'agent');
  const values = { ...current.values };
  if (!values.enabled && values.model) values.enabled = true;
  if (values.customerAgent === 'off') values.customerAgent = 'suggest';
  if (
    values.enabled === current.values.enabled &&
    values.customerAgent === current.values.customerAgent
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
    [...Object.values(demoAgentBackground), ...legacyDemoAgentBackgrounds].some(
      (text) => text === values.background,
    )
  )
    values.background = '';
  if (
    values.customerAgentName === DEMO_AGENT_NAME ||
    values.customerAgentName === LEGACY_DEMO_AGENT_NAME
  )
    values.customerAgentName = '';
  if (
    values.background === current.values.background &&
    values.customerAgentName === current.values.customerAgentName
  )
    return 'unchanged';
  return saveSetting(connection, 'agent', values, current.version, actorId);
}
