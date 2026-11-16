import type { DatabaseConnection } from '@nocobase/db';

import { str } from './service.js';

interface ReplyProgress {
  textDone: boolean;
  done: string[];
  refused: string[];
  noteDone: boolean;
  lastId: string;
  /** Files uploaded already, whose links may still need posting. */
  uploaded?: Record<string, string>;
}

/** Checkpoints confirmed sends in the existing delivery payload, so later-file retries skip completed steps. */
export function replyProgress(
  connection: DatabaseConnection,
  deliveryId: string,
  given: unknown,
  key: string,
) {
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
      .updateTable('supportImDeliveries')
      .set({ payload: JSON.stringify({ ...payload, [key]: state }) })
      .where('id', '=', deliveryId)
      .execute();
  };
  return { state, remaining, save };
}
