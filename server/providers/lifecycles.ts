import type { Application } from '@nocobase/app-server/application';
import { jobExecutorServiceToken } from '@nocobase/app-server/jobs';
import { loggingToken } from '@nocobase/app-server/logging';
import {
  databaseManagerToken,
  type DatabaseConnection,
  type DatabaseManager,
} from '@nocobase/db';
import {
  createRepositoryLifecycleStore,
  LIFECYCLE_COLLECTIONS,
  LIFECYCLE_PARAMETER_COLLECTIONS,
  LifecycleRuntime,
  StoredLifecycleParameters,
  type LifecycleParameterStore,
  type LifecycleStore,
} from '@nocobase/lifecycle';
import {
  createLifecycleJobs,
  type LifecycleJobs,
} from '@nocobase/lifecycle/jobs';
import {
  createServiceToken,
  ServiceProvider,
  type ServiceToken,
} from '@nocobase/service-provider';

import {
  approvalLifecycle,
  type ApprovalLifecycleServices,
} from '../lifecycles/approvals.js';
import { emitTicketWebhooks } from '../support/webhook-events.js';
import { configuredApprovers, decidesApprovals } from '../support/approvals.js';
import { recordEndedNextResponse } from '../support/next-responses.js';
import { activeUsers, userNames } from '../support/tickets.js';
import { inboxRuntime, noticeSafely } from '../support/inbox.js';
import { queueFollowUp, queueFollowUps } from '../support/agent-runs.js';
import { presetParameters, returnTicketsForTask } from '../support/presets.js';
import { approvalNotices } from '../support/inbox-senders.js';
import {
  taskLifecycle,
  type TaskLifecycleServices,
} from '../lifecycles/tasks.js';
import {
  ticketLifecycle,
  type SubstatusRef,
  type TicketLifecycleServices,
} from '../lifecycles/tickets.js';
import { sortableId } from '../support/ticket-rows.js';
import {
  LIFECYCLE_PARAMETER_SCOPE,
  savedConfiguration,
} from '../support/lifecycle-parameters.js';
import type { TicketState } from '../support/values.js';

/** The application's package name, which scopes its jobs. */
const SCOPE = 'nocosupport';

export { LIFECYCLE_PARAMETER_SCOPE };

export const lifecycleRuntimeToken: ServiceToken<LifecycleRuntime> =
  createServiceToken<LifecycleRuntime>('app/lifecycle-runtime');

/** The stored parameters, which workflow management reads and saves. */
export const lifecycleParametersToken: ServiceToken<LifecycleParameterStore> =
  createServiceToken<LifecycleParameterStore>('app/lifecycle-parameters');

/** Work the sweep does besides triggers and pruning, such as waking scheduled tickets. */
export const lifecycleSweepToken: ServiceToken<{
  sweep(): Promise<void>;
}> = createServiceToken('app/lifecycle-sweep');

function substatusRef(row: Record<string, unknown>): SubstatusRef {
  return {
    id: String(row.id),
    status: String(row.status) as TicketState,
    key: String(row.key),
    enabled: Boolean(row.enabled),
    isDefault: Boolean(row.isDefault),
  };
}

/** The tickets lifecycle's reads and writes, through the transaction a transition runs in. */
export function ticketLifecycleServices(
  connection: DatabaseConnection,
): TicketLifecycleServices {
  return {
    substatuses: {
      find: async (id) => {
        const row = await connection
          .repository('ticketSubstatuses')
          .findOne({ filter: { id } });
        return row ? substatusRef(row) : undefined;
      },
      defaultOf: async (status) => {
        const row = await connection
          .repository('ticketSubstatuses')
          .findOne({ filter: { status, isDefault: true } });
        return row ? substatusRef(row) : undefined;
      },
      // An enabled sub-status of the status by its built-in key, such as `closed`.
      byKey: async (status, key) => {
        const row = await connection
          .repository('ticketSubstatuses')
          .findOne({ filter: { status, key, enabled: true } });
        return row ? substatusRef(row) : undefined;
      },
    },
    nextResponses: {
      ended: (previous, now) =>
        recordEndedNextResponse(connection, previous, now),
    },
    timeline: {
      activity: async ({ ticketId, at, actor, action, changes }) => {
        // A transition a customer caused through the portal is theirs: their account is linked to a contact.
        const customer =
          !actor.system &&
          Boolean(
            await connection.query
              .selectFrom('contacts')
              .select('id')
              .where('userId', '=', actor.id)
              .executeTakeFirst(),
          );
        await connection.repository('ticketEntries').createOne({
          values: {
            id: sortableId(),
            ticketId,
            at,
            type: 'activity',
            actorType: actor.system
              ? 'system'
              : customer
                ? 'customer'
                : 'person',
            actorId: actor.system ? null : actor.id,
            content: null,
            action,
            changes: changes.map((change) => ({ ...change })),
            customerVisible: false,
          },
        });
        await connection.query
          .updateTable('tickets')
          .set({ updatedAt: at })
          .where('id', '=', ticketId)
          .execute();
        await emitTicketWebhooks(connection, {
          ticketId,
          at,
          type: 'activity',
          action,
          changes,
        });
      },
    },
  };
}

/** Whether a transition may give the agents work: not when the demo dataset writes its story. */
interface AgentWork {
  readonly agents: boolean;
}

/** The tasks lifecycle's writes, through the transaction a transition runs in. */
export function taskLifecycleServices(
  connection: DatabaseConnection,
  { agents }: AgentWork = { agents: true },
): TaskLifecycleServices {
  const entry = (actorSystem: boolean | undefined, actorId: string) => ({
    actorType: actorSystem ? 'system' : 'person',
    actorId: actorSystem ? null : actorId,
  });
  return {
    timeline: {
      task: async (taskId, { at, actor, action, changes }) => {
        await connection.repository('taskEntries').createOne({
          values: {
            id: sortableId(),
            taskId,
            at,
            type: 'activity',
            ...entry(actor.system, actor.id),
            content: null,
            action,
            changes: changes.map((change) => ({ ...change })),
          },
        });
      },
      linkedTickets: async (taskId) => {
        const rows = await connection.query
          .selectFrom('ticketTaskLinks')
          .select('ticketId')
          .where('taskId', '=', taskId)
          .orderBy('createdAt', 'asc')
          .execute();
        return rows.map((row) => String(row.ticketId));
      },
      ticket: async (ticketId, { at, actor, action, changes }) => {
        await connection.repository('ticketEntries').createOne({
          values: {
            id: sortableId(),
            ticketId,
            at,
            type: 'activity',
            ...entry(actor.system, actor.id),
            content: null,
            action,
            changes: changes.map((change) => ({ ...change })),
            customerVisible: false,
          },
        });
        await connection.query
          .updateTable('tickets')
          .set({ updatedAt: at })
          .where('id', '=', ticketId)
          .execute();
      },
    },
    tickets: {
      taskCompleted: async ({ taskId, title, actorId, entryId }) => {
        try {
          await returnTicketsForTask(connection, {
            taskId,
            title,
            actorId,
            entryId,
          });
          // What the task means for each customer is drafted for the ticket's owner to send.
          if (agents) await queueFollowUps(connection, taskId, new Date());
        } catch (error) {
          inboxRuntime.current?.warn(
            "Telling tickets' owners about a task failed.",
            {
              taskId,
              error: error instanceof Error ? error.message : String(error),
            },
          );
        }
      },
    },
  };
}

/** The approvals lifecycle's reads and writes, through the transaction a transition runs in. */
export function approvalLifecycleServices(
  connection: DatabaseConnection,
  { agents }: AgentWork = { agents: true },
): ApprovalLifecycleServices {
  return {
    approvals: {
      item: async (id) => {
        const row = await connection.query
          .selectFrom('approvalItems')
          .select(['id', 'key', 'name', 'enabled'])
          .where('id', '=', id)
          .executeTakeFirst();
        return row
          ? {
              id: String(row.id),
              key: String(row.key),
              name: typeof row.name === 'string' ? row.name : null,
              enabled: Boolean(row.enabled),
            }
          : undefined;
      },
      // An enabled colleague who may decide approvals.
      eligibleApprover: async (userId) =>
        (await activeUsers(connection, [userId])).has(userId) &&
        (await decidesApprovals(connection, userId)),
      personName: async (userId) =>
        (await userNames(connection, [userId])).get(userId)?.name ?? null,
      configuredApprovers: (input) => configuredApprovers(connection, input),
    },
    timeline: {
      ticket: async (ticketId, { at, actor, action, changes }) => {
        await connection.repository('ticketEntries').createOne({
          values: {
            id: sortableId(),
            ticketId,
            at,
            type: 'activity',
            actorType: actor.system ? 'system' : 'person',
            actorId: actor.system ? null : actor.id,
            content: null,
            action,
            changes: changes.map((change) => ({ ...change })),
            customerVisible: false,
          },
        });
        await connection.query
          .updateTable('tickets')
          .set({ updatedAt: at })
          .where('id', '=', ticketId)
          .execute();
      },
    },
    inbox: {
      approval: async (record, fact, actorId) => {
        await noticeSafely(connection, 'approval', (savepoint) =>
          approvalNotices(savepoint, record, fact, actorId),
        );
        // What the decision means for the customer is drafted for the ticket's owner to send.
        if (
          agents &&
          (fact === 'approved' || fact === 'rejected') &&
          record.ticketId
        )
          await queueFollowUp(connection, String(record.ticketId), new Date());
      },
    },
  };
}

/** Registers the application's lifecycles, with their services and parameters, on a runtime. */
export function registerLifecycles(
  runtime: LifecycleRuntime,
  database: DatabaseManager,
  parameters: LifecycleParameterStore,
  work: AgentWork = { agents: true },
): void {
  runtime.register(ticketLifecycle, {
    // A transition hands its transaction's connection; outside one, reads go through the default connection.
    services: (handle) =>
      ticketLifecycleServices(
        (handle as DatabaseConnection | undefined) ?? database.connection(),
      ),
    parameterConfiguration: {
      store: parameters,
      scope: () => LIFECYCLE_PARAMETER_SCOPE,
    },
  });
  runtime.register(approvalLifecycle, {
    services: (handle) =>
      approvalLifecycleServices(
        (handle as DatabaseConnection | undefined) ?? database.connection(),
        work,
      ),
    parameterConfiguration: {
      store: parameters,
      scope: () => LIFECYCLE_PARAMETER_SCOPE,
    },
  });
  runtime.register(taskLifecycle, {
    services: (handle) =>
      taskLifecycleServices(
        (handle as DatabaseConnection | undefined) ?? database.connection(),
        work,
      ),
  });
}

/**
 * A runtime of the same lifecycles on the same store, keeping time by `clock`: the demo dataset (server/support/demo)
 * writes its story through it, each transition dated when the story says it happened. It has no effect jobs (no
 * lifecycle here declares an effect); triggers and sweeps stay with the application's runtime.
 */
export function createClockedLifecycleRuntime(
  database: DatabaseManager,
  parameters: LifecycleParameterStore,
  clock: () => Date,
): LifecycleRuntime {
  const runtime = new LifecycleRuntime({
    store: createRepositoryLifecycleStore(database, {
      collections: LIFECYCLE_COLLECTIONS,
    }),
    clock,
  });
  // The story's tasks and approvals are history: they give the agents nothing to do.
  registerLifecycles(runtime, database, parameters, { agents: false });
  return runtime;
}

/** The one lifecycle runtime of the application, its store, its parameter store and the jobs that run its sweep. */
export default class LifecycleProvider extends ServiceProvider<Application> {
  public readonly name: string = 'app/lifecycle-provider';
  private jobs: LifecycleJobs | undefined;
  private runtime: LifecycleRuntime | undefined;
  private store: LifecycleStore | undefined;

  public override register(): void {
    this.app.container.singleton(lifecycleRuntimeToken, () =>
      this.lifecycleRuntime(),
    );
    this.app.container.singleton(lifecycleParametersToken, () =>
      this.parameters(),
    );
    // What a lifecycle's parameters are set to now, read where no record is at hand: what a new record would be
    // created with. A caller may hand the root connection, which is no transaction: the store reads on its own then.
    presetParameters.current = async (lifecycle, transaction) =>
      (
        await savedConfiguration(
          this.parameters(),
          lifecycle,
          transaction && transaction !== this.database().connection()
            ? transaction
            : undefined,
        )
      )?.values;
    presetParameters.frozen = async (lifecycle, recordIds, transaction) =>
      new Map(
        [
          ...(await this.parameters().snapshots(
            LIFECYCLE_PARAMETER_SCOPE,
            lifecycle,
            recordIds,
            transaction && transaction !== this.database().connection()
              ? transaction
              : undefined,
          )),
        ].map(([id, snapshot]) => [id, snapshot.values]),
      );
  }

  public override async start(): Promise<void> {
    // Without the application's migrations (an embedded test scope, a database not yet migrated) there is nothing
    // to sweep or recover: starting the jobs would only fail on the missing log tables.
    const effectRuns = await this.database()
      .collections()
      .get(LIFECYCLE_COLLECTIONS.effectRuns)
      .catch(() => undefined);
    if (!effectRuns) {
      this.app.container
        .resolve(loggingToken)
        .getLogger('lifecycle')
        .warn(
          'The lifecycle tables are missing: lifecycle jobs are not started.',
        );
      return;
    }
    await this.effectJobs().start(this.lifecycleRuntime());
  }

  public override async shutdown(): Promise<void> {
    await this.jobs?.shutdown();
  }

  private database(): DatabaseManager {
    return this.app.container.resolve(databaseManagerToken);
  }

  private lifecycleStore(): LifecycleStore {
    this.store ??= createRepositoryLifecycleStore(this.database(), {
      collections: LIFECYCLE_COLLECTIONS,
    });
    return this.store;
  }

  private parameters(): LifecycleParameterStore {
    return new StoredLifecycleParameters(
      this.lifecycleStore(),
      LIFECYCLE_PARAMETER_COLLECTIONS,
    );
  }

  private effectJobs(): LifecycleJobs {
    if (this.jobs) return this.jobs;
    const executors = this.app.container.resolve(jobExecutorServiceToken);
    this.jobs = createLifecycleJobs({
      jobs: executors.getJobExecutor(SCOPE),
      schedule: executors.getScheduleExecutor(SCOPE),
      jobName: `${SCOPE}/lifecycle-effect`, // stored with every queued task: keep it stable
      sweepEveryMs: 60_000,
      onSweep: async () => {
        await this.lifecycleRuntime().prune({
          olderThan: new Date(Date.now() - 7 * 86_400_000),
        });
        if (this.app.container.has(lifecycleSweepToken))
          await this.app.container.resolve(lifecycleSweepToken).sweep();
      },
    });
    return this.jobs;
  }

  private lifecycleRuntime(): LifecycleRuntime {
    if (this.runtime) return this.runtime;
    const logger = this.app.container
      .resolve(loggingToken)
      .getLogger('lifecycle');
    const runtime = new LifecycleRuntime({
      store: this.lifecycleStore(),
      dispatcher: this.effectJobs(),
      logger: {
        warn: (message, details) => logger.warn({ details }, message),
        error: (message, details) => logger.error({ details }, message),
      },
    });
    registerLifecycles(
      runtime,
      this.database(),
      this.app.container.resolve(lifecycleParametersToken),
    );
    this.runtime = runtime;
    return runtime;
  }
}
