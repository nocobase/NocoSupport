import { randomUUID } from 'node:crypto';
import type { DatabaseConnection } from '@nocobase/db';

import { FILES_COLLECTION, FILES_DISK, filesRuntime } from '../files.js';
import type { DemoAttachment } from './content/types.js';
import { DEMO_LOGOS } from './logos.js';

/** Small synthetic customer files, stored on their timeline entry so normal attachment reads and removal apply. */
export async function storeDemoAttachments(
  connection: DatabaseConnection,
  input: {
    readonly entryId: string;
    readonly actorId: string;
    readonly company: string;
    readonly files: readonly DemoAttachment[];
    readonly at: Date;
  },
): Promise<{
  readonly markdown: string;
  readonly files: readonly {
    id: string;
    name: string;
    mimeType: string;
    url: null;
  }[];
}> {
  const disk = filesRuntime.current?.disk();
  if (!disk) throw new Error('No disk is available to store demo attachments.');
  const files = [];
  const links = [];
  for (const file of input.files) {
    const image = file.kind === 'logo';
    const bytes = image
      ? Buffer.from(DEMO_LOGOS[input.company], 'base64')
      : Buffer.from(file.text);
    const { name } = file;
    const mimeType = image ? 'image/png' : file.mimeType;
    const ext = name.slice(name.lastIndexOf('.') + 1);
    const id = randomUUID();
    const key = `objects/${id}.${ext}`;
    await disk.put(key, bytes);
    await connection.query
      .insertInto(FILES_COLLECTION)
      .values({
        id,
        disk: FILES_DISK,
        key,
        filename: name,
        ext,
        mimeType,
        size: bytes.length,
        createdAt: input.at,
        updatedAt: input.at,
        uploadedById: input.actorId,
        ownerType: 'ticketEntry',
        ownerId: input.entryId,
        attachedAt: input.at,
      })
      .execute();
    files.push({
      id: `FDEMO${id.replaceAll('-', '').slice(0, 8).toUpperCase()}`,
      name,
      mimeType,
      url: null,
    });
    links.push(`${image ? '!' : ''}[${name}](attachment://${id})`);
  }
  return { markdown: links.join('\n\n'), files };
}
