import { schedulerServiceToken } from '@nocobase/app-plugin-scheduler/server/tokens';
import { i18nToken } from '@nocobase/app-server/i18n';
import { createAppTest } from '@nocobase/app-testing/server';
import { APP_NS } from '@nocobase/i18n';
import { expect } from 'vitest';

import locales from '../../server/locales/index.js';
import { createStandaloneServer } from '../../server/standalone.js';
import { UNATTACHED_RETENTION_HOURS } from '../../server/support/files.js';

/**
 * The application's own scheduled tasks carry translation keys, so the Schedules page names them in the reader's
 * language, and keep the names the Scheduler stores them under: a renamed task would lose its paused state and history.
 */

const TASKS = {
  'support.reminders': 'reminders',
  'support.fileCleanup': 'fileCleanup',
  'support.knowledgeSync': 'knowledgeSync',
} as const;

type Texts = Record<string, { title: string; description: string }>;

const schedulerTexts = async (locale: keyof typeof locales): Promise<Texts> => {
  const loaded = (await locales[locale]()) as {
    default: { scheduler: Texts };
  };
  return loaded.default.scheduler;
};

const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
  },
});

test('every business schedule of the application is stored with translation keys', async ({
  app,
  connection,
}) => {
  expect(app.container.has(schedulerServiceToken)).toBe(true);
  const rows = await connection.query
    .selectFrom('scheduleDefinitions')
    .select(['jobName', 'titleI18n', 'descriptionI18n'])
    .where('visibility', '=', 'business')
    .where('lifecycleState', '=', 'active')
    .execute();
  const stored = Object.fromEntries(
    rows.map((row) => [
      row.jobName,
      [row.titleI18n, row.descriptionI18n].map(
        (label) => JSON.parse(String(label)) as unknown,
      ),
    ]),
  );
  expect(stored).toEqual(
    Object.fromEntries(
      Object.entries(TASKS).map(([job, name]) => [
        job,
        ['title', 'description'].map((part) => ({
          key: `scheduler.${name}.${part}`,
          ns: APP_NS,
        })),
      ]),
    ),
  );
});

test('the running application words each task in the reader’s language, with the real retention', async ({
  app,
}) => {
  const i18n = app.container.resolve(i18nToken);
  for (const locale of Object.keys(locales)) {
    const texts = await schedulerTexts(locale);
    await i18n.ensureLocaleLoaded(locale);
    const t = i18n.getFixedT(APP_NS, locale);
    for (const name of Object.values(TASKS))
      for (const part of ['title', 'description'] as const) {
        expect(texts[name][part], `${locale} ${name}`).toBeTruthy();
        expect(t(`scheduler.${name}.${part}`)).toBe(texts[name][part]);
      }
    expect(texts.fileCleanup.description, `${locale} retention`).toContain(
      String(UNATTACHED_RETENTION_HOURS),
    );
  }
});
