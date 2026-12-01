import { z } from 'zod';

/** A connection as the settings API answers it: never a secret, only which secret fields hold a value. */
export interface ConnectionView {
  readonly id: string;
  readonly platform: string;
  readonly name: string;
  readonly enabled: boolean;
  readonly settings: Record<string, unknown>;
  readonly identity: Record<string, unknown> | null;
  readonly state: 'off' | 'ok' | 'error';
  readonly lastError: string | null;
  readonly checkedAt: string | null;
  readonly failures: number;
  readonly pausedUntil: string | null;
  readonly secretsSet: string[];
  readonly platformRegistered: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ConnectionRunView {
  readonly id: string;
  readonly kind: string;
  readonly state: 'running' | 'succeeded' | 'failed' | 'skipped';
  readonly startedAt: string;
  readonly finishedAt: string | null;
  readonly error: string | null;
  readonly counts: Record<string, number> | null;
}

export interface ConnectionPlatformView {
  readonly id: string;
  readonly secretFields: string[];
  readonly webhook: boolean;
  readonly longLived: boolean;
}

export interface ConnectionRunOutcomeView {
  readonly state: 'succeeded' | 'failed' | 'skipped';
  readonly runId: string;
  readonly error: string | null;
  readonly connection: ConnectionView;
}

export interface WebhookReceiptView {
  readonly received: boolean;
  readonly duplicate: boolean;
}

const jsonObject = z.record(z.string(), z.unknown());

export const ConnectionSchema: z.ZodType<ConnectionView> = z
  .object({
    id: z.string(),
    platform: z
      .string()
      .meta({ description: 'The platform id, such as `discord`.' }),
    name: z.string(),
    enabled: z.boolean(),
    settings: jsonObject.meta({
      description: 'The non-secret settings the platform validates.',
    }),
    identity: jsonObject.nullable().meta({
      description: 'What the last successful test found, such as the bot.',
    }),
    state: z.enum(['off', 'ok', 'error']),
    lastError: z.string().nullable(),
    checkedAt: z.string().nullable(),
    failures: z
      .number()
      .int()
      .meta({ description: 'Consecutive failed scheduled runs.' }),
    pausedUntil: z.string().nullable().meta({
      description: 'Scheduled runs are skipped until then after failures.',
    }),
    secretsSet: z.array(z.string()).meta({
      description:
        'The secret fields that hold a value. Values are never answered.',
    }),
    platformRegistered: z.boolean().meta({
      description:
        'Whether the platform plugin is registered in this application.',
    }),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .meta({ ref: 'ConnectionsConnection' });

export const ConnectionRunSchema: z.ZodType<ConnectionRunView> = z
  .object({
    id: z.string(),
    kind: z.string().meta({ description: 'Such as `test`, `sync` or `pull`.' }),
    state: z.enum(['running', 'succeeded', 'failed', 'skipped']),
    startedAt: z.string(),
    finishedAt: z.string().nullable(),
    error: z.string().nullable().meta({
      description:
        'The failure, or why the run was skipped: `DISABLED`, `PAUSED` or `BUSY`.',
    }),
    counts: z.record(z.string(), z.number()).nullable(),
  })
  .meta({ ref: 'ConnectionsRun' });

export const ConnectionPlatformSchema: z.ZodType<ConnectionPlatformView> = z
  .object({
    id: z.string(),
    secretFields: z.array(z.string()),
    webhook: z.boolean().meta({ description: 'Whether it takes webhooks.' }),
    longLived: z.boolean().meta({
      description: 'Whether it holds a connection open while enabled.',
    }),
  })
  .meta({ ref: 'ConnectionsPlatform' });

export const ConnectionRunOutcomeSchema: z.ZodType<ConnectionRunOutcomeView> = z
  .object({
    state: z.enum(['succeeded', 'failed', 'skipped']),
    runId: z.string(),
    error: z.string().nullable(),
    connection: ConnectionSchema,
  })
  .meta({ ref: 'ConnectionsRunOutcome' });

export const WebhookReceiptSchema: z.ZodType<WebhookReceiptView> = z.object({
  received: z.boolean(),
  duplicate: z.boolean().meta({
    description: 'The event was delivered before and is stored once.',
  }),
});

export interface ConnectionParamsInput {
  readonly connectionId: string;
}
export interface ListConnectionsQueryInput {
  readonly platform?: string | undefined;
}
export interface ListRunsQueryInput {
  readonly limit?: number | undefined;
}
export interface CreateConnectionBody {
  readonly platform: string;
  readonly name: string;
  readonly enabled?: boolean | undefined;
  readonly settings?: Record<string, unknown> | undefined;
  readonly secrets?: Record<string, string | null> | undefined;
}
export interface UpdateConnectionBody {
  readonly name?: string | undefined;
  readonly enabled?: boolean | undefined;
  readonly settings?: Record<string, unknown> | undefined;
  readonly secrets?: Record<string, string | null> | undefined;
}

export const ConnectionParams: z.ZodType<ConnectionParamsInput> =
  z.strictObject({
    connectionId: z.string().min(1).max(64),
  });

export const ListConnectionsQuery: z.ZodType<ListConnectionsQueryInput> =
  z.strictObject({
    platform: z.string().min(1).max(64).optional().meta({
      description: 'Only the connections of this platform.',
    }),
  });

export const ListRunsQuery: z.ZodType<ListRunsQueryInput> = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const SecretsInput = z
  .record(z.string(), z.string().max(8192).nullable())
  .meta({
    description:
      'Secret fields to set. A field left out keeps its value; `null` clears it.',
  });

export const CreateConnectionInput: z.ZodType<CreateConnectionBody> =
  z.strictObject({
    platform: z.string().min(1).max(64),
    name: z.string().trim().min(1).max(255),
    enabled: z.boolean().optional(),
    settings: jsonObject.optional(),
    secrets: SecretsInput.optional(),
  });

export const UpdateConnectionInput: z.ZodType<UpdateConnectionBody> =
  z.strictObject({
    name: z.string().trim().min(1).max(255).optional(),
    enabled: z.boolean().optional(),
    settings: jsonObject.optional(),
    secrets: SecretsInput.optional(),
  });
