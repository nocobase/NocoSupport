import { randomUUID } from 'node:crypto';
import type { DatabaseConnection } from '@nocobase/db';

import { FILES_COLLECTION, FILES_DISK, filesRuntime } from '../files.js';
import { DEMO_LOGOS } from './logos.js';

/** Small synthetic customer files, stored on their timeline entry so normal attachment reads and removal apply. */
export async function storeDemoAttachments(
  connection: DatabaseConnection,
  input: {
    readonly entryId: string;
    readonly actorId: string;
    readonly company: string;
    readonly kinds: readonly ('image' | 'csv')[];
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
  for (const kind of input.kinds) {
    const image = kind === 'image';
    const bytes = image
      ? Buffer.from(DEMO_LOGOS[input.company], 'base64')
      : Buffer.from(
          'store,priceGroup,status\nSH-001,summer,missing\nSH-002,summer,missing\nSH-003,summer,missing\nSH-004,summer,missing\nSH-005,summer,missing\n',
        );
    const id = randomUUID();
    const ext = image ? 'png' : 'csv';
    const name = image ? 'store-logo.png' : 'affected-stores.csv';
    const mimeType = image ? 'image/png' : 'text/csv';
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
