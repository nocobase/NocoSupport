import path from 'node:path';
import { existsSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

import { AppCommand, CommandError } from '@nocobase/app-cli';
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { Flags } from '@oclif/core';

import { supportDemoToken } from '../../server/providers/demo.js';
import { supportAgentsToken } from '../../server/providers/support-agents.js';
import {
  queueTicketAgentRuns,
  queueTranslation,
} from '../../server/support/agent-runs.js';
import { TITLE } from '../../server/providers/support-agents/translate.js';
import zhCN from '../../server/support/demo/content/zh-CN.js';
import {
  storyBefore,
  storyWithoutArticles,
  storyWithoutBrief,
  storyWithoutCustomerReply,
} from '../../server/support/demo/replay.js';
import { readSetting, saveSetting } from '../../server/support/settings.js';
import { sortableId } from '../../server/support/ticket-rows.js';
import { assertEvalModelArgument } from './lib/eval-context.js';

const HOUR = 60 * 60 * 1000;
/** How long the runs of one ticket may take before the replay gives up on them. */
const RUNS_WAIT_MS = 15 * 60 * 1000;

/**
 * Records what the agents find on one demo ticket with a real model, for the story to carry it
 * (`.agents/rules/demo-data.md`). It runs in an installation of its own, never one people use: start it with
 * `APP_STORAGE_DIR` naming an empty directory whose database `db apply` has just created.
 *
 * `arrival` imports the story as it stood the moment the ticket came in, the ticket as its customer sent it, and
 * lets triage, the look for the same problem and the investigation run on it as they would then. `brief` imports the
 * whole story and asks for the ticket's summary with its next step. Either writes every run's result, process and the
 * records' keys to `--out`, for a person to check before the story takes it. `reply` imports the whole story and lets
 * the customer agent, on trial, answer the ticket's customer as their latest message came in. `translate` imports the
 * whole story and translates the ticket's title, opening and every customer message into each language of `--into`.
 */
export default class DemoReplay extends AppCommand {
  static override summary =
    'Run the agents on one demo ticket as it came in, or for its summary, in an installation of its own';
  static override description =
    'Development only. Needs APP_STORAGE_DIR set to an empty directory with a freshly applied database; refuses the application’s own storage and any installation with tickets. Copies the named model service from the given database and calls that model: calls are charged by its service.';

  static override flags = {
    ticket: Flags.string({
      description: 'The demo ticket, by its key in the story.',
      required: true,
    }),
    phase: Flags.string({
      description:
        'arrival: triage, same problem and investigation as it came in; brief: its summary over the whole story; reply: the customer agent on trial after its customer’s latest message; gap: the customer agent on trial as it came in, without the articles of --without, for a gap later filled by them; advice: where its open knowledge gap belongs, asked for over the whole story; translate: what its customer wrote, into each language of --into.',
      options: ['arrival', 'brief', 'reply', 'gap', 'advice', 'translate'],
      required: true,
    }),
    without: Flags.string({
      description:
        'For gap: the articles, by key, written only after the ticket came in, comma separated.',
    }),
    into: Flags.string({
      description:
        'For translate: the languages to translate into, comma separated, such as en-US,ja-JP.',
    }),
    model: Flags.string({
      description: 'The model as service/model.',
      required: true,
    }),
    'model-from': Flags.string({
      description:
        'The SQLite database to copy the model service from, read only; defaults to the application’s own.',
    }),
    out: Flags.string({
      description: 'Where to write what the runs found, as JSON.',
      required: true,
    }),
  };

  override async run() {
    const { flags } = await this.parse(DemoReplay);
    assertEvalModelArgument(flags.model);
    // Checked before anything is copied or imported: a story is long to import only to find it has no such ticket.
    if (!zhCN.tickets.some((one) => one.key === flags.ticket))
      throw new CommandError(`No demo ticket is called ${flags.ticket}.`, {
        code: 'TICKET_NOT_FOUND',
      });
    const slash = flags.model.indexOf('/');
    const model = {
      modelService: flags.model.slice(0, slash),
      model: flags.model.slice(slash + 1),
    };
    const own = path.resolve(this.rootDir, 'storage');
    const storage = process.env.APP_STORAGE_DIR
      ? path.resolve(process.env.APP_STORAGE_DIR)
      : null;
    if (!storage || storage === own)
      throw new CommandError(
        'The replay runs only in an installation of its own.',
        {
          code: 'OWN_INSTALLATION_REQUIRED',
          suggestions: [
            'Set APP_STORAGE_DIR to an empty directory and run `pnpm nocobase db apply` with it first.',
          ],
        },
      );
    const from = path.resolve(
      flags['model-from'] ?? path.join(own, 'database.sqlite'),
    );
    const replayDatabase = path.join(storage, 'database.sqlite');
    if (!existsSync(replayDatabase))
      throw new CommandError('The replay’s database has not been made.', {
        code: 'DATABASE_MISSING',
        suggestions: [
          'Run `pnpm nocobase db apply` with the same APP_STORAGE_DIR first.',
        ],
      });
    copyModelService(from, replayDatabase, model.modelService);
    const found = await this.withApp(async ({ app }) => {
      await app.start();
      const database = app.container.resolve(databaseManagerToken);
      const connection = database.connection();
      const tickets = await connection.query
        .selectFrom('tickets')
        .select('id')
        .limit(1)
        .execute();
      if (tickets.length)
        throw new CommandError('This installation already has tickets.', {
          code: 'INSTALLATION_NOT_EMPTY',
        });
      const actorId = await administrator(connection);
      const story =
        flags.phase === 'arrival'
          ? storyBefore(zhCN, flags.ticket)
          : flags.phase === 'reply'
            ? {
                content: storyWithoutCustomerReply(zhCN, flags.ticket),
                hoursAgo: 0,
              }
            : flags.phase === 'brief'
              ? { content: storyWithoutBrief(zhCN, flags.ticket), hoursAgo: 0 }
              : flags.phase === 'gap'
                ? storyWithoutArticles(
                    storyBefore(zhCN, flags.ticket),
                    (flags.without ?? '').split(','),
                  )
                : { content: zhCN, hoursAgo: 0 };
      const into = (flags.into ?? '')
        .split(',')
        .map((one) => one.trim())
        .filter(Boolean);
      if (flags.phase === 'translate' && !into.length)
        throw new CommandError('Name the languages to translate into.', {
          code: 'INTO_REQUIRED',
        });
      // Moved on by the ticket's own age, so it comes in now and the runs read the story as it stood then.
      await app.container.resolve(supportDemoToken).replay({
        actorId,
        content: story.content,
        now: new Date(Date.now() + story.hoursAgo * HOUR),
      });
      await turnAgentsOn(connection, model, actorId, flags.phase);
      const target = zhCN.tickets.find((one) => one.key === flags.ticket)!;
      const row = await connection.query
        .selectFrom('tickets')
        .select(['id', 'createdAt'])
        .where('title', '=', target.title)
        .executeTakeFirstOrThrow();
      const ticketId = String(row.id);
      const service = app.container.resolve(supportAgentsToken);
      const deadline = Date.now() + RUNS_WAIT_MS;
      const settle = async () => {
        while (await unfinished(connection, ticketId)) {
          if (Date.now() > deadline)
            throw new CommandError('The runs did not finish in time.', {
              code: 'RUNS_TIMED_OUT',
            });
          await service.drain(new Date());
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      };
      if (flags.phase === 'arrival')
        await queueTicketAgentRuns(connection, ticketId, new Date(), 'manual');
      else if (flags.phase === 'brief')
        await queueBrief(connection, ticketId, actorId);
      else if (flags.phase === 'reply' || flags.phase === 'gap')
        await queueRun(connection, ticketId, 'reply', actorId);
      else if (flags.phase === 'advice') {
        const gap = await connection.query
          .selectFrom('supportKnowledgeGaps')
          .select('id')
          .where('ticketId', '=', ticketId)
          .where('status', '=', 'open')
          .executeTakeFirst();
        if (!gap)
          throw new CommandError('The ticket has no open knowledge gap.', {
            code: 'NO_GAP',
          });
        // Asked for as a person asks on the Knowledge gaps page: carried out at once, on their word.
        await service.adviseGap({
          gapId: String(gap.id),
          authorizedById: actorId,
        });
      }
      if (flags.phase === 'translate') {
        const messages = await connection.query
          .selectFrom('ticketEntries')
          .select('id')
          .where('ticketId', '=', ticketId)
          .where('type', '=', 'customerMessage')
          .orderBy('id')
          .execute();
        const pieces = [TITLE, null, ...messages.map((one) => String(one.id))];
        // One language at a time: a piece already on its way into one is not queued into another meanwhile.
        for (const language of into) {
          for (const piece of pieces)
            await queueTranslation(
              connection,
              ticketId,
              piece,
              new Date(),
              actorId,
              language,
            );
          await settle();
        }
      } else await settle();
      return describe(connection, ticketId, new Date(String(row.createdAt)));
    });
    const { writeFile } = await import('node:fs/promises');
    await writeFile(flags.out, `${JSON.stringify(found, null, 2)}\n`);
    for (const run of found.runs)
      this.log(`${run.capability}: ${run.status} (${run.model})`);
    return { out: flags.out, runs: found.runs.length };
  }
}

/**
 * The model service, its sealed key with it, row for row as the database it is copied from keeps it, written into the
 * replay's database before the application starts: its model services are read once, as it starts.
 */
function copyModelService(from: string, to: string, name: string): void {
  const source = new DatabaseSync(from, { readOnly: true });
  let row: Record<string, SQLInputValue> | undefined;
  try {
    row = source
      .prepare('select * from ag_model_services where name = ?')
      .get(name) as Record<string, SQLInputValue> | undefined;
  } finally {
    source.close();
  }
  if (!row)
    throw new CommandError(`No model service is called ${name}.`, {
      code: 'MODEL_SERVICE_NOT_FOUND',
    });
  const target = new DatabaseSync(to);
  try {
    const columns = Object.keys(row);
    target.prepare('delete from ag_model_services where name = ?').run(name);
    target
      .prepare(
        `insert into ag_model_services (${columns.join(', ')}) values (${columns.map(() => '?').join(', ')})`,
      )
      .run(...columns.map((column) => row[column]));
  } finally {
    target.close();
  }
}

/** The installation's first account, which installing made its administrator. */
async function administrator(connection: DatabaseConnection): Promise<string> {
  const user = await connection.query
    .selectFrom('user')
    .select('id')
    .orderBy('createdAt')
    .executeTakeFirst();
  if (!user)
    throw new CommandError('This installation has no account.', {
      code: 'NO_ACCOUNT',
    });
  return String(user.id);
}

/** Only what the replay records runs: nothing that writes to customers, and no weekly insight. */
async function turnAgentsOn(
  connection: DatabaseConnection,
  model: { modelService: string; model: string },
  actorId: string,
  phase: string,
): Promise<void> {
  const current = await readSetting(connection, 'agent');
  const saved = await saveSetting(
    connection,
    'agent',
    {
      ...current.values,
      enabled: true,
      model,
      triage: 'auto',
      grouping: 'suggest',
      investigation: 'on',
      nextStep: 'on',
      // On trial for the reply it records: a draft waits for a person, nothing goes out.
      customerAgent: phase === 'reply' || phase === 'gap' ? 'suggest' : 'off',
      insights: 'off',
      draft: 'off',
      gapAdvice: phase === 'advice' ? 'on' : 'off',
      assistant: 'off',
      translate: phase === 'translate' ? 'on' : 'off',
    },
    current.version,
    actorId,
  );
  if (saved === 'stale')
    throw new CommandError('The Agent settings changed meanwhile.', {
      code: 'SETTINGS_CHANGED',
    });
}

/** Asked for as a person asks again on the ticket's page. */
async function queueBrief(
  connection: DatabaseConnection,
  ticketId: string,
  actorId: string,
): Promise<void> {
  const setting = await readSetting(connection, 'agent');
  const now = new Date();
  await connection.query
    .insertInto('supportAgentRuns')
    .values({
      id: sortableId(),
      capability: 'nextStep',
      ticketId,
      status: 'queued',
      trigger: 'person',
      settingVersion: setting.version,
      authorizedById: actorId,
      attempts: 0,
      nextAttemptAt: now,
      createdAt: now,
    })
    .execute();
}

/** Queued as a customer's latest message queues it, for the ticket as it stands. */
async function queueRun(
  connection: DatabaseConnection,
  ticketId: string,
  capability: 'reply',
  actorId: string,
): Promise<void> {
  const setting = await readSetting(connection, 'agent');
  const now = new Date();
  await connection.query
    .insertInto('supportAgentRuns')
    .values({
      id: sortableId(),
      capability,
      ticketId,
      status: 'queued',
      trigger: 'customerMessage',
      settingVersion: setting.version,
      authorizedById: setting.updatedById ?? actorId,
      attempts: 0,
      nextAttemptAt: now,
      createdAt: now,
    })
    .execute();
}

async function unfinished(
  connection: DatabaseConnection,
  ticketId: string,
): Promise<boolean> {
  const row = await connection.query
    .selectFrom('supportAgentRuns')
    .select('id')
    .where('ticketId', '=', ticketId)
    .where('status', 'in', ['queued', 'running'])
    .executeTakeFirst();
  return row !== undefined;
}

const parsed = (value: unknown): unknown => {
  if (typeof value !== 'string') return value ?? null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
};

/**
 * Every run on the ticket with what it found, its process and how long after the ticket came in it finished, and the
 * keys the story names this installation's tags, tickets and tasks by, so its ids can be read back into the story.
 */
async function describe(
  connection: DatabaseConnection,
  ticketId: string,
  createdAt: Date,
) {
  const runs = await connection.query
    .selectFrom('supportAgentRuns')
    .selectAll()
    .where('ticketId', '=', ticketId)
    .orderBy('id')
    .execute();
  // What the runs read and wrote on, for a translation's or a reply's source entry to be read back into the story.
  const entries = await connection.query
    .selectFrom('ticketEntries')
    .select(['id', 'type', 'at', 'content'])
    .where('ticketId', '=', ticketId)
    .orderBy('id')
    .execute();
  const suggestions = await connection.query
    .selectFrom('supportAgentSuggestions')
    .select(['action', 'status', 'runId'])
    .where('ticketId', '=', ticketId)
    .execute();
  const gaps = await connection.query
    .selectFrom('supportKnowledgeGaps')
    .select(['question', 'status', 'runId', 'advice', 'adviceRunId'])
    .where('ticketId', '=', ticketId)
    .execute();
  const tags = await connection.query
    .selectFrom('tags')
    .select(['id', 'name'])
    .execute();
  const tickets = await connection.query
    .selectFrom('tickets')
    .select(['id', 'number', 'title'])
    .execute();
  const tasks = await connection.query
    .selectFrom('tasks')
    .select(['id', 'number', 'title'])
    .execute();
  const tagKey = new Map(zhCN.tags.map((tag) => [tag.name, tag.key]));
  const ticketKey = new Map(zhCN.tickets.map((one) => [one.title, one.key]));
  const taskKey = new Map(zhCN.tasks.map((one) => [one.title, one.key]));
  const keyOf = {
    ticket: new Map(
      tickets.map((one) => [String(one.id), ticketKey.get(String(one.title))]),
    ),
    task: new Map(
      tasks.map((one) => [String(one.id), taskKey.get(String(one.title))]),
    ),
  };
  const numberOf = {
    ticket: new Map(
      tickets.map((one) => [
        Number(one.number),
        ticketKey.get(String(one.title)),
      ]),
    ),
    task: new Map(
      tasks.map((one) => [Number(one.number), taskKey.get(String(one.title))]),
    ),
  };
  // A note links what it cites by this installation's ids; a summary names it by number. Either is read back into
  // the story's keys (`{{ticket:<key>}}`, `{{task:<key>}}`), which the import numbers and links as it numbers them.
  const noteRefs = (note: string) =>
    note.replace(
      /\[[^\]]*\]\([^)]*\/(tickets\/everything|tasks\/mine)\/([\w-]+)\)/gu,
      (link, page: string, id: string) => {
        const kind = page === 'tasks/mine' ? 'task' : 'ticket';
        const key = keyOf[kind].get(id);
        return key ? `{{${kind}:${key}}}` : link;
      },
    );
  const summaryRefs = (summary: string) =>
    summary.replace(
      /(?<![\w/#-])(#|T-)(\d+)(?!\d)/gu,
      (ref, mark: string, number: string) => {
        const kind = mark === '#' ? 'ticket' : 'task';
        const key = numberOf[kind].get(Number(number));
        return key ? `{{${kind}:${key}}}` : ref;
      },
    );
  const recordable = (result: unknown) => {
    const value = result as Record<string, unknown> | null;
    if (typeof value?.note === 'string')
      return { ...value, note: noteRefs(value.note) };
    if (typeof value?.summary === 'string')
      return { ...value, summary: summaryRefs(value.summary) };
    return value;
  };
  return {
    runs: runs.map((run) => ({
      capability: String(run.capability),
      status: String(run.status),
      failureCode: run.failureCode ?? null,
      model: `${String(run.modelService)}/${String(run.model)}`,
      skillVersion: run.skillVersion ?? null,
      sourceEntryId: run.sourceEntryId ?? null,
      targetLanguage: run.targetLanguage ?? null,
      attempts: Number(run.attempts),
      hoursAfterCreated: run.finishedAt
        ? (new Date(String(run.finishedAt)).getTime() - createdAt.getTime()) /
          HOUR
        : null,
      result: parsed(run.result),
      /** The result as the story records it: what it names, by the story's keys. */
      recordable: recordable(parsed(run.result)),
      trace: parsed(run.trace),
    })),
    entries: entries.map((entry) => ({
      id: String(entry.id),
      type: String(entry.type),
      at: entry.at,
      content: entry.content,
    })),
    suggestions,
    gaps,
    tags: Object.fromEntries(
      tags.map((tag) => [String(tag.id), tagKey.get(String(tag.name)) ?? null]),
    ),
    tickets: Object.fromEntries(
      tickets.map((one) => [
        String(one.id),
        {
          number: Number(one.number),
          key: ticketKey.get(String(one.title)) ?? null,
        },
      ]),
    ),
    tasks: Object.fromEntries(
      tasks.map((one) => [
        String(one.id),
        {
          number: Number(one.number),
          key: taskKey.get(String(one.title)) ?? null,
        },
      ]),
    ),
  };
}
