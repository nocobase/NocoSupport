import type { DatabaseConnection } from '@nocobase/db';

// Reading a remote file within a bound, and checkpointing a reply's sends so a retry skips what already went.

/** A file a received message brought, as Teams or Graph describes it. */
export interface TeamsFileRef {
  readonly url: string;
  readonly name: string;
  readonly size?: number;
  readonly mimeType?: string;
}

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

/** Reads a remote file with a hard bound, including chunked responses without Content-Length. */
export async function readFile(
  response: Response,
  maxBytes: number,
): Promise<Uint8Array> {
  if (!response.ok) throw new Error('FILE_NOT_FETCHED');
  if (Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    throw new Error('FILE_TOO_LARGE');
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) throw new Error('FILE_TOO_LARGE');
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return Buffer.concat(chunks);
}

export interface ReplyProgress {
  textDone: boolean;
  done: string[];
  refused: string[];
  noteDone: boolean;
  lastId: string;
  /** Files uploaded already, whose links may still need posting. */
  uploaded?: Record<string, string>;
}

/**
 * Checkpoints confirmed sends in the outbound row's payload under `teamsProgress`, so a retry after a later file failed
 * skips the words and files already sent: Teams takes no idempotency key.
 */
export function replyProgress(
  connection: DatabaseConnection,
  outboundId: string,
  given: unknown,
): {
  state: ReplyProgress;
  remaining: string[];
  save: () => Promise<void>;
} {
  const key = 'teamsProgress';
  const payload = (given ?? {}) as Record<string, unknown>;
  const ids = Array.isArray(payload.fileIds)
    ? [...new Set(payload.fileIds.map(str).filter(Boolean))]
    : [];
  const state = (payload[key] as ReplyProgress | undefined) ?? {
    textDone: false,
    done: [],
    refused: [],
    noteDone: false,
    lastId: '',
  };
  const remaining = ids.filter(
    (id) => !state.done.includes(id) && !state.refused.includes(id),
  );
  const save = async () => {
    await connection.query
      .updateTable('messagingOutbound')
      .set({ payload: JSON.stringify({ ...payload, [key]: state }) })
      .where('id', '=', outboundId)
      .execute();
  };
  return { state, remaining, save };
}
