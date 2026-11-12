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

// Where a file written into a message's words stands until the file is stored, by the channel's own key for it.
const MARKER = /\u2063file:([^\u2063]*)\u2063/gu;

/** The marker for a file written into a message's words, by the channel's key for it. */
export function fileMarker(key: string): string {
  return `\u2063file:${key}\u2063`;
}

/** Words without their files' markers, such as for a title. */
export function withoutFileMarkers(words: string): string {
  return words
    .replace(MARKER, '')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();
}

/**
 * Words with each file written into them where it stood, as the text of a record writes one (`![name](attachment://id)`
 * for an image, `[name](attachment://id)` for any other); a marker whose file was not kept is left out.
 */
export function placeFiles(
  words: string,
  stored: StoredImFiles['stored'],
  keyOf: ReadonlyMap<File, string>,
): string {
  const placed = new Map(
    stored.flatMap(({ file, id, mimeType }) => {
      const key = keyOf.get(file);
      const name = file.name.replace(/[[\]]/gu, '');
      // An image is a paragraph of its own, whatever line it was put on, so the words never run around it; any other
      // file is a link within the line.
      return key
        ? [
            [
              key,
              mimeType.startsWith('image/')
                ? `\n\n![${name}](attachment://${id})\n\n`
                : `[${name}](attachment://${id})`,
            ] as const,
          ]
        : [];
    }),
  );
  return words
    .replace(MARKER, (_, key: string) => placed.get(key) ?? '')
    .replace(/[ \t]*\n[ \t]*/gu, '\n')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();
}

/** A file a message brought that its ticket did not take, and why, in the upload policy's reasons where it is one of them. */
export interface RefusedImFile {
  readonly name: string;
  readonly reason: string;
}

/** What storing a message's files came to: those kept, each with its record's id, and those refused, with why. */
export interface StoredImFiles {
  readonly stored: readonly {
    readonly file: File;
    readonly id: string;
    readonly mimeType: string;
  }[];
  readonly refused: readonly RefusedImFile[];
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
): Promise<StoredImFiles> {
  const refused: RefusedImFile[] = [];
  const stored: { file: File; id: string; mimeType: string }[] = [];
  if (!files.length) return { stored, refused };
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
    stored.push({
      file,
      id: str(record.id),
      mimeType: str((record as unknown as Row).mimeType),
    });
  }
  return { stored, refused };
}
