import type { ServerFileRepositoryManager } from '@nocobase/app-plugin-file/server';
import type { DatabaseConnection } from '@nocobase/db';

import {
  FILES_ACCESS_PATH,
  FILES_COLLECTION,
  FILES_DISK,
  filesRuntime,
  uploadRefusal,
} from '../../support/files.js';
import { readSetting } from '../../support/settings.js';
import { str, type Row } from './service.js';

/** A file a message brought that its ticket did not take, and why, in the upload policy's reasons where it is one of them. */
export interface RefusedImFile {
  readonly name: string;
  readonly reason: string;
}

/**
 * Stores the files a channel's message brought on what they belong to, in the transaction of the change, uploaded by
 * the channel's service account. A file the upload policy refuses is left out, its stored copy removed, and answered
 * with why, for the ticket to say under the message.
 */
export async function storeImFiles(
  manager: ServerFileRepositoryManager,
  connection: DatabaseConnection,
  app: Row,
  files: readonly File[],
  owner: { readonly type: 'ticket' | 'ticketEntry'; readonly id: string },
): Promise<RefusedImFile[]> {
  const refused: RefusedImFile[] = [];
  if (!files.length) return refused;
  const policy = (await readSetting(connection, 'uploads')).values;
  for (const file of files) {
    const repository = manager.repository(FILES_COLLECTION, {
      transaction: connection,
      disk: FILES_DISK,
      accessPath: FILES_ACCESS_PATH,
      policy: {
        read: true,
        create: {
          scope: true,
          defaults: { uploadedById: str(app.serviceUserId) },
        },
        update: false,
        delete: false,
      },
    });
    const { record } = await repository.uploadOne({ file });
    const refusal = await uploadRefusal(record as unknown as Row, policy);
    if (refusal) {
      refused.push({ name: file.name, reason: refusal.reason });
      await connection.query
        .deleteFrom(FILES_COLLECTION)
        .where('id', '=', str(record.id))
        .execute();
      await filesRuntime.current
        ?.disk()
        .delete(str((record as unknown as Row).key))
        .catch(() => undefined);
      continue;
    }
    await connection.repository(FILES_COLLECTION).updateOne({
      filter: { id: record.id },
      values: {
        ownerType: owner.type,
        ownerId: owner.id,
        attachedAt: new Date(),
      },
    });
  }
  return refused;
}
