import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

import { createStandaloneServer } from '../../server/standalone.js';
import {
  clearAgentBackground,
  DEMO_AGENT_NAME,
  importAgentBackground,
  turnDemoAgentsOn,
} from '../../server/support/demo/agent-background.js';
import { demoAgentBackground } from '../../server/support/demo/content/agent-background/index.js';
import { legacyDemoAgentBackgrounds } from '../../server/support/demo/content/agent-background/legacy.js';
import {
  AgentSettings,
  readSetting,
  saveSetting,
  settingHistory,
} from '../../server/support/settings.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  config: { auth: { secret: 'test-auth-secret-at-least-32-characters' } },
});

test.beforeEach(async ({ connection }) => {
  for (const table of ['supportSettings', 'supportSettingChanges'])
    await connection.query
      .deleteFrom(table)
      .where('key', '=', 'agent')
      .execute();
});

for (const language of ['zh-CN', 'en-US'] as const) {
  test(`fills empty instructions in ${language}, preserves settings and records both versions`, async ({
    connection,
  }) => {
    const initial = await readSetting(connection, 'agent');
    const values = {
      ...initial.values,
      triage: 'off' as const,
      workingLanguage: 'en-US' as const,
    };
    await saveSetting(connection, 'agent', values, 0, 'administrator');
    const text = demoAgentBackground[language];
    expect(text.length).toBeGreaterThan(0);
    expect(text.length).toBeLessThanOrEqual(4000);
    expect(
      AgentSettings.safeParse({ ...values, background: text }).success,
    ).toBe(true);

    const filled = {
      ...values,
      background: text,
      customerAgentName: DEMO_AGENT_NAME,
      // The dataset's team writes in its language.
      workingLanguage: language,
    };
    expect(await importAgentBackground(connection, language, 'importer')).toBe(
      'saved',
    );
    expect(await readSetting(connection, 'agent')).toMatchObject({
      version: 2,
      updatedById: 'importer',
      values: filled,
    });
    expect(await importAgentBackground(connection, language, 'importer')).toBe(
      'unchanged',
    );
    expect(await clearAgentBackground(connection, 'remover')).toBe('saved');
    // Removal empties what the demo filled and leaves the working language.
    const cleared = { ...values, workingLanguage: language };
    expect(await readSetting(connection, 'agent')).toMatchObject({
      version: 3,
      updatedById: 'remover',
      values: cleared,
    });
    expect(await clearAgentBackground(connection, 'remover')).toBe('unchanged');
    const history = await settingHistory(connection, 'agent');
    expect(history).toHaveLength(3);
    expect(history[0]).toMatchObject({
      actorId: 'remover',
      previous: filled,
      values: cleared,
    });
    expect(history[1]).toMatchObject({
      actorId: 'importer',
      previous: values,
      values: filled,
    });
  });
}

test('fills never-saved and legacy missing instructions using the default empty value', async ({
  connection,
}) => {
  expect(await importAgentBackground(connection, 'zh-CN', 'importer')).toBe(
    'saved',
  );
  expect(await settingHistory(connection, 'agent')).toMatchObject([
    { version: 1, previous: null },
  ]);
  const current = await readSetting(connection, 'agent');
  const { background: _background, ...legacy } = current.values;
  await connection.query
    .updateTable('supportSettings')
    .set({ values: JSON.stringify(legacy) })
    .where('key', '=', 'agent')
    .execute();
  expect(await importAgentBackground(connection, 'en-US', 'importer')).toBe(
    'saved',
  );
  expect((await readSetting(connection, 'agent')).values.background).toBe(
    demoAgentBackground['en-US'],
  );
});

test('empties what an import made before the vendor was renamed filled in', async ({
  connection,
}) => {
  const initial = await readSetting(connection, 'agent');
  for (const [index, background] of legacyDemoAgentBackgrounds.entries()) {
    await saveSetting(
      connection,
      'agent',
      { ...initial.values, background, customerAgentName: 'Noco' },
      index * 2,
      'importer',
    );
    expect(await clearAgentBackground(connection, 'remover')).toBe('saved');
    expect((await readSetting(connection, 'agent')).values).toMatchObject({
      background: '',
      customerAgentName: '',
    });
  }
});

for (const background of [
  'Our support policy',
  ' \n',
  `${demoAgentBackground['zh-CN']} `,
  demoAgentBackground['en-US'].replace('Perchwood', 'Our company'),
]) {
  test(`preserves existing or edited instructions ${JSON.stringify(background.slice(0, 24))}`, async ({
    connection,
  }) => {
    const initial = await readSetting(connection, 'agent');
    const values = { ...initial.values, background, customerAgentName: 'Ada' };
    await saveSetting(connection, 'agent', values, 0, 'administrator');
    expect(await importAgentBackground(connection, 'zh-CN', 'importer')).toBe(
      'unchanged',
    );
    expect(await clearAgentBackground(connection, 'remover')).toBe('unchanged');
    expect(await readSetting(connection, 'agent')).toMatchObject({
      version: 1,
      updatedById: 'administrator',
      values,
    });
    expect(await settingHistory(connection, 'agent')).toHaveLength(1);
  });
}

test('fills the sender name alone where the background is another person’s, and leaves a name somebody changed', async ({
  connection,
}) => {
  const initial = await readSetting(connection, 'agent');
  const values = { ...initial.values, background: 'Our support policy' };
  await saveSetting(connection, 'agent', values, 0, 'administrator');
  expect(await importAgentBackground(connection, 'en-US', 'importer')).toBe(
    'saved',
  );
  expect((await readSetting(connection, 'agent')).values).toMatchObject({
    background: 'Our support policy',
    customerAgentName: DEMO_AGENT_NAME,
  });
  expect(await clearAgentBackground(connection, 'remover')).toBe('saved');
  expect((await readSetting(connection, 'agent')).values).toMatchObject({
    background: 'Our support policy',
    customerAgentName: '',
  });
  // Renamed since the import, even by a letter: it is theirs, and removing the demo leaves it.
  const current = await readSetting(connection, 'agent');
  await saveSetting(
    connection,
    'agent',
    { ...current.values, customerAgentName: `${DEMO_AGENT_NAME}a` },
    current.version,
    'administrator',
  );
  expect(await clearAgentBackground(connection, 'remover')).toBe('unchanged');
});

test('turns the agents back on at the end of an import once a model is chosen, and leaves the rest as it is', async ({
  connection,
}) => {
  // On by default, with no model yet: the switch stays as it is, and the customer agent still goes on trial, which
  // the story's untaken tickets show.
  expect(await turnDemoAgentsOn(connection, 'importer')).toBe('saved');
  expect((await readSetting(connection, 'agent')).values).toMatchObject({
    enabled: true,
    model: null,
    customerAgent: 'suggest',
  });
  const initial = await readSetting(connection, 'agent');
  await saveSetting(
    connection,
    'agent',
    {
      ...initial.values,
      // Someone turned them off; with a model chosen, the import turns them back on.
      enabled: false,
      model: { modelService: 'ollama', model: 'chat' },
      draft: 'off',
    },
    initial.version,
    'administrator',
  );
  expect(await turnDemoAgentsOn(connection, 'importer')).toBe('saved');
  expect((await readSetting(connection, 'agent')).values).toMatchObject({
    enabled: true,
    model: { modelService: 'ollama', model: 'chat' },
    draft: 'off',
  });
  // Already on: nothing more is saved.
  expect(await turnDemoAgentsOn(connection, 'importer')).toBe('unchanged');
});
