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

/**
 * Stores the files a channel's message brought on what they belong to, in the transaction of the change, uploaded by
 * the channel's service account. A file the upload policy refuses either fails the whole change (`throw`), or is left
 * out (`skip`), its stored copy removed: what a group channel does, whose words already said which were not kept.
 */
export async function storeImFiles(
  manager: ServerFileRepositoryManager,
  connection: DatabaseConnection,
  app: Row,
  files: readonly File[],
  owner: { readonly type: 'ticket' | 'ticketEntry'; readonly id: string },
  refused: 'throw' | 'skip',
): Promise<void> {
  if (!files.length) return;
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
      if (refused === 'throw') throw new Error(refusal.reason);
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
}
