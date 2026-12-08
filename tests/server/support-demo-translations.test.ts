import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, expect, vi } from 'vitest';

import { supportDemoToken } from '../../server/providers/demo.js';
import { supportAgentsToken } from '../../server/providers/support-agents.js';
import { createStandaloneServer } from '../../server/standalone.js';
import zhCN from '../../server/support/demo/content/zh-CN.js';
import { imReply } from '../../server/support/im-auto-replies.js';
import { completeAcks } from '../../server/support/acknowledgements.js';
import { appendEntry } from '../../server/support/tickets.js';
import { FakeModel } from './fixtures/fake-model.js';

// Keep the real import, channels, tables and cleanup; unrelated business stories are covered by the full-dataset suite.
vi.mock('../../server/support/demo/content/index.js', async (original) => {
  const actual =
    await original<
      typeof import('../../server/support/demo/content/index.js')
    >();
  const content = actual.demoContent['zh-CN'];
  return {
    ...actual,
    demoContent: {
      'zh-CN': {
        ...content,
        companies: content.companies.filter((c) =>
          content.tickets.some((t) => t.translation && t.company === c.key),
        ),
        contacts: content.contacts.filter((c) =>
          content.tickets.some((t) => t.translation && t.contact === c.key),
        ),
        terms: content.terms.filter((term) =>
          content.tickets.some(
            (t) => t.translation && t.company === term.company,
          ),
        ),
        imGroups: content.imGroups.filter((g) =>
          content.tickets.some((t) => t.translation && t.group === g.key),
        ),
        tickets: content.tickets.filter((t) => t.translation),
        tasks: [],
        approvals: [],
        articles: [],
        sources: [],
        mails: [],
        formRequests: [],
      },
    },
  };
});

const test = createAppTest({
  createServer: createStandaloneServer,
  scope: 'test',
  config: {
    app: { publicOrigin: 'http://localhost' },
    foundation: { scanOnStart: false },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    secrets: {
      keys: [
        {
          version: 1,
          key: 'c9f1a7e24b6d08f35e12ab7c4d9036e1f8a2c5b7d3e60f19a4c8b2e7d1f05a36',
        },
      ],
    },
  },
});
const model = new FakeModel();
beforeAll(() => model.start());
afterAll(() => model.stop());

type Session = Awaited<ReturnType<typeof signIn>>;
async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
) {
  const response = await session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return {
    status: response.status,
    body: (await response.json()) as Record<string, any>,
  };
}

for (const configured of [false, true]) {
  test(`preloads every translation ${configured ? 'with translation enabled and a fake model' : 'without a model'}, reads and reimports without translation runs`, async ({
    app,
    testApp,
  }) => {
    model.requests.length = 0;
    const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
    const db = app.container.resolve(databaseManagerToken);
    const query = db.connection().query;
    const demo = app.container.resolve(supportDemoToken);
    if (configured) {
      const service = await send(admin, 'POST', '/agents/services', {
        title: 'Local translation test',
        provider: 'openai-compatible',
        baseUrl: model.baseUrl,
        apiKey: 'test-key',
        models: [{ value: 'fake-chat', kind: 'chat' }],
      });
      expect(service.status).toBe(201);
      const setting = await send(admin, 'GET', '/supportSettings/agent');
      expect(
        (
          await send(admin, 'PUT', '/supportSettings/agent', {
            version: setting.body.data.version,
            values: {
              enabled: true,
              model: {
                modelService: service.body.data.name,
                model: 'fake-chat',
              },
              translate: 'on',
              triage: 'off',
              nextStep: 'off',
              insights: 'off',
              grouping: 'off',
            },
          })
        ).status,
      ).toBe(200);
    }
    const translationRuns = () =>
      query
        .selectFrom('supportAgentRuns')
        .select('id')
        .where('capability', 'in', [
          'translate',
          'translateReply',
          'translateAck',
        ])
        .execute();
    const stories = zhCN.tickets.filter((t) => t.translation);
    expect(stories.map((t) => t.language).sort()).toEqual([
      'de-DE',
      'en-US',
      'en-US',
      'en-US',
      'en-US',
      'en-US',
      'en-US',
      'es-ES',
      'ja-JP',
      'ko-KR',
      'ru-RU',
    ]);
    {
      expect(
        (await send(admin, 'POST', '/demoData/import', { language: 'zh-CN' }))
          .status,
      ).toBe(202);
      await demo.idle();
      expect((await send(admin, 'GET', '/demoData')).body.data).toMatchObject({
        status: 'present',
        error: null,
      });
      expect(await translationRuns()).toEqual([]);
      // Repeated import is refused before it can duplicate messages or translations.
      expect(
        (await send(admin, 'POST', '/demoData/import', { language: 'zh-CN' }))
          .status,
      ).toBe(400);
      for (const story of stories) {
        const ticket = await query
          .selectFrom('tickets')
          .selectAll()
          .where('title', '=', story.title)
          .executeTakeFirstOrThrow();
        const id = String(ticket.id);
        expect(ticket.customerLanguage).toBe(story.language);
        const last = story.steps
          .filter((step) => step.kind === 'pause' || step.kind === 'complete')
          .at(-1);
        expect(ticket.status).toBe(
          last?.kind === 'pause'
            ? 'paused'
            : last?.kind === 'complete'
              ? 'done'
              : 'open',
        );
        const read = await send(admin, 'GET', `/tickets/${id}`);
        expect(read.status).toBe(200);
        const entries = await query
          .selectFrom('ticketEntries')
          .selectAll()
          .where('ticketId', '=', id)
          .execute();
        const translations = await send(
          admin,
          'GET',
          `/tickets/${id}/translations`,
        );
        expect(translations.status).toBe(200);
        expect(translations.body.data).toContainEqual(
          expect.objectContaining({
            sourceKey: 'ticket',
            state: 'ready',
            language: story.language,
            title: story.translation!.title,
            text: story.translation!.text,
            runId: null,
          }),
        );
        // The title by itself in the team's language too, as the heading reads it.
        expect(translations.body.data).toContainEqual(
          expect.objectContaining({
            sourceKey: 'title',
            targetLanguage: 'zh-CN',
            text: story.translation!.title,
          }),
        );
        const customerSteps = story.steps.filter(
          (step) => step.kind === 'customer',
        );
        const messages = entries.filter((e) => e.type === 'customerMessage');
        expect(messages).toHaveLength(
          customerSteps.length + (story.source === 'email' ? 1 : 0),
        );
        for (const entry of messages) {
          const step = customerSteps.find((s) => s.text === entry.content);
          const text =
            step?.translation ??
            (entry.content === story.description
              ? story.translation!.text
              : undefined);
          expect(text).toBeTruthy();
          expect(translations.body.data).toContainEqual(
            expect.objectContaining({
              sourceKey: entry.id,
              text,
              state: 'ready',
              runId: null,
            }),
          );
        }
        // Into each other language too: the title by itself, the opening, and every message, a mail's first one
        // being the opening again.
        const other = Object.entries(story.translatedInto ?? {});
        expect(other.length).toBeGreaterThan(0);
        for (const [language, pieces] of other) {
          const into = translations.body.data.filter(
            (row: { targetLanguage: string }) =>
              row.targetLanguage === language,
          );
          expect(into).toContainEqual(
            expect.objectContaining({
              sourceKey: 'title',
              text: pieces.title.text,
            }),
          );
          expect(into).toContainEqual(
            expect.objectContaining({
              sourceKey: 'ticket',
              text: pieces.opening.text,
            }),
          );
          for (const step of customerSteps)
            expect(into.map((row: { text: string }) => row.text)).toContain(
              step.kind === 'customer' && step.translatedInto![language].text,
            );
          expect(into).toHaveLength(messages.length + 2);
        }
        expect(translations.body.data).toHaveLength(
          messages.length + 2 + other.length * (messages.length + 2),
        );
        for (const step of story.steps.filter((s) => s.kind === 'reply')) {
          expect(step.original).toBeTruthy();
          expect(entries).toContainEqual(
            expect.objectContaining({
              type: 'reply',
              content: step.text,
              originalContent: step.original,
              originalLanguage: 'zh-CN',
            }),
          );
        }
        if (
          [
            'slack',
            'feishu',
            'discord',
            'teams',
            'wechat',
            'whatsapp',
          ].includes(story.source)
        ) {
          const ack = await query
            .selectFrom('messagingOutbound')
            .select('content')
            .where('subjectId', '=', id)
            .where('kind', '=', 'ack')
            .executeTakeFirstOrThrow();
          expect(ack.content).toBe(
            await imReply(
              db.connection(),
              story.source,
              'ack',
              story.language!,
              { number: Number(ticket.number) },
            ),
          );
          expect(ack.content).toContain(String(ticket.number));
        } else if (story.source === 'email') {
          const ack = await query
            .selectFrom('supportMailDeliveries')
            .select('text')
            .where('ticketId', '=', id)
            .where('entryId', 'is', null)
            .executeTakeFirstOrThrow();
          expect(ack.text).toBe(
            completeAcks('mail', zhCN.mailbox.acks)[story.language!].replaceAll(
              '{{number}}',
              String(ticket.number),
            ),
          );
        }
      }
      expect(await translationRuns()).toEqual([]);
      await app.container
        .resolve(supportAgentsToken)
        .drain(new Date(Date.now() + 60_000));
      expect(model.requests).toHaveLength(0);
      expect((await send(admin, 'POST', '/demoData/clear', {})).status).toBe(
        202,
      );
      await demo.idle();
      expect((await send(admin, 'GET', '/demoData')).body.data).toMatchObject({
        status: 'none',
        error: null,
      });
      for (const table of [
        'tickets',
        'ticketEntries',
        'supportTranslations',
        'supportAgentRuns',
        'messagingThreads',
        'supportMailThreads',
      ] as const)
        expect(await query.selectFrom(table).select('id').execute()).toEqual(
          [],
        );
    }
    if (configured) {
      // The demo's translations are its own: a new customer message after it is not translated by itself, since nothing
      // is until a colleague asks.
      expect(
        (await send(admin, 'POST', '/demoData/import', { language: 'zh-CN' }))
          .status,
      ).toBe(202);
      await demo.idle();
      // Every piece the story translated, into each language it was translated into: the opening (and a mail's first
      // message, which repeats it), the title by itself, and each customer message.
      const pieces = (ticket: (typeof stories)[number]) => {
        const steps = ticket.steps.filter((step) => step.kind === 'customer');
        const mail = ticket.source === 'email' ? 1 : 0;
        return (
          (ticket.translation ? (ticket.translation.title ? 2 : 1) + mail : 0) +
          steps.filter((step) => step.kind === 'customer' && step.translation)
            .length +
          Object.keys(ticket.translatedInto ?? {}).reduce(
            (sum, language) =>
              sum +
              2 +
              mail +
              steps.filter(
                (step) =>
                  step.kind === 'customer' && step.translatedInto?.[language],
              ).length,
            0,
          )
        );
      };
      expect(
        await query.selectFrom('supportTranslations').select('id').execute(),
      ).toHaveLength(stories.reduce((sum, one) => sum + pieces(one), 0));
      const ticket = await query
        .selectFrom('tickets')
        .select('id')
        .where('title', '=', stories[0]!.title)
        .executeTakeFirstOrThrow();
      await appendEntry(db.connection(), {
        ticketId: String(ticket.id),
        at: new Date(),
        type: 'customerMessage',
        actorType: 'customer',
        actorId: null,
        content: 'Please check the new invoice as well.',
        customerVisible: true,
      });
      await app.container
        .resolve(supportAgentsToken)
        .drain(new Date(Date.now() + 60_000));
      expect(await translationRuns()).toEqual([]);
    }
  });
}
