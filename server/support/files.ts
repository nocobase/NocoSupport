// Attachments. Files are uploaded through `@nocobase/app-plugin-file`'s File Repository into the `supportFiles`
// collection (the `supportFiles` exposure, routes in server/routes/files.ts) before the business write that uses
// them. Until then a file belongs to its uploader alone and expires after `UNATTACHED_RETENTION_HOURS`. Saving the
// ticket, the message, the note, the task or the company attaches the files it names (`fileIds`):
// each becomes the owning record's, for good, and is read and downloaded only by who may see that record. A failed
// save attaches nothing, so the uploads stay usable for the retry.

import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';

import { ApiError } from '@nocobase/app-server/router';
import type { DatabaseConnection } from '@nocobase/db';

import { toDate } from './ticket-rows.js';

type Row = Record<string, unknown>;

export const FILES_COLLECTION = 'supportFiles';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
/**
 * Whether an id from a request can name a file. A file's id is a UUID column on PostgreSQL, which refuses other text
 * with an error rather than finding no row, so an id is checked before it is queried.
 */
export const isFileId = (id: string): boolean => UUID.test(id);
export const FILES_EXPOSURE = 'supportFiles';
export const FILES_ACCESS_PATH = '/uploads/support';
export const FILES_DISK = 'local';
/** An upload not attached within this many hours is deleted by the cleanup task. */
export const UNATTACHED_RETENTION_HOURS = 24;

export const FILE_OWNERS = [
  'ticket',
  'ticketEntry',
  'task',
  'taskEntry',
  'company',
  // A company's logo: the company's too, but never among its attachments (`companies.logoFileId` names it).
  'companyLogo',
] as const;
export type FileOwner = (typeof FILE_OWNERS)[number];

/** The image types a company logo may be, by extension. SVG is left out: the bytes are served as a download type. */
export const LOGO_EXTENSIONS: readonly string[] = [
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
];
/** The largest logo, in bytes. */
export const LOGO_MAX_SIZE = 2 * 1024 * 1024;

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

/** A disk as attachments need it: read the first bytes, delete an object. */
export interface FilesDisk {
  getStream(key: string): Promise<Readable>;
  put(key: string, contents: Uint8Array): Promise<void>;
  delete(key: string): Promise<void>;
  copy(source: string, destination: string): Promise<void>;
}

/** What the files provider fills at boot: the application's base path for content URLs, and the disk. */
export const filesRuntime: {
  current: { basePath: string; disk: () => FilesDisk } | null;
} = { current: null };

export interface FileView {
  readonly id: string;
  readonly filename: string;
  readonly ext: string;
  readonly mimeType: string;
  readonly size: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** Where its bytes are downloaded, with the application's base path: an attachment, for an authorized caller. */
  readonly contentUrl: string;
  /** Whether the page may preview it (a safe image, PDF, text, audio, video or OOXML); false: download only. */
  readonly inline: boolean;
}

/** The types the page may preview, by extension, with the media type the server serves them as. */
export const PREVIEWABLE: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  pdf: 'application/pdf',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  log: 'text/plain',
  json: 'application/json',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

/**
 * The media type a stored file is served as, from its extension rather than what the browser said: a previewable
 * type's own, anything else `application/octet-stream`.
 */
export const servedMimeType = (ext: string): string =>
  PREVIEWABLE[ext.toLowerCase()] ?? 'application/octet-stream';

export function contentUrlOf(row: Row): string {
  const base = (filesRuntime.current?.basePath ?? '').replace(/\/$/, '');
  const ext = str(row.ext);
  return `${base}${FILES_ACCESS_PATH}/${str(row.id)}${ext ? `.${ext}` : ''}`;
}

export function fileView(row: Row): FileView {
  return {
    id: str(row.id),
    filename: str(row.filename),
    ext: str(row.ext),
    mimeType: str(row.mimeType),
    size: Number(row.size),
    createdAt: toDate(row.createdAt)?.toISOString() ?? '',
    updatedAt: toDate(row.updatedAt)?.toISOString() ?? '',
    contentUrl: contentUrlOf(row),
    inline: str(row.ext).toLowerCase() in PREVIEWABLE,
  };
}

/** The files of each owner, in the order they were uploaded. */
export async function filesOf(
  connection: DatabaseConnection,
  ownerType: FileOwner,
  ownerIds: readonly string[],
): Promise<Map<string, FileView[]>> {
  const result = new Map<string, FileView[]>();
  const ids = [...new Set(ownerIds.filter(Boolean))];
  if (!ids.length) return result;
  const rows = await connection.query
    .selectFrom(FILES_COLLECTION)
    .selectAll()
    .where('ownerType', '=', ownerType)
    .where('ownerId', 'in', ids)
    .orderBy('createdAt', 'asc')
    .orderBy('id', 'asc')
    .execute();
  for (const row of rows) {
    const list = result.get(str(row.ownerId)) ?? [];
    list.push(fileView(row));
    result.set(str(row.ownerId), list);
  }
  return result;
}

/** A company's logo as the page shows it: its bytes, for whoever may view the company. */
export interface CompanyLogoView {
  readonly fileId: string;
  readonly mimeType: string;
  /** Where the image is read, with the application's base path. */
  readonly contentUrl: string;
  readonly updatedAt: string;
}

export function companyLogoView(row: Row): CompanyLogoView {
  return {
    fileId: str(row.id),
    mimeType: servedMimeType(str(row.ext)),
    contentUrl: contentUrlOf(row),
    updatedAt: toDate(row.updatedAt)?.toISOString() ?? '',
  };
}

/** The logo of each company that has one, by company id: the file its `logoFileId` names, if it is still its logo. */
export async function companyLogos(
  connection: DatabaseConnection,
  companies: readonly Row[],
): Promise<Map<string, CompanyLogoView>> {
  const result = new Map<string, CompanyLogoView>();
  const ids = [
    ...new Set(companies.map((row) => str(row.logoFileId)).filter(Boolean)),
  ];
  if (!ids.length) return result;
  const rows = await connection.query
    .selectFrom(FILES_COLLECTION)
    .select(['id', 'ext', 'ownerId', 'updatedAt'])
    .where('id', 'in', ids)
    .where('ownerType', '=', 'companyLogo')
    .execute();
  const files = new Map(rows.map((row) => [str(row.id), row]));
  for (const company of companies) {
    const file = files.get(str(company.logoFileId));
    if (file && str(file.ownerId) === str(company.id))
      result.set(str(company.id), companyLogoView(file));
  }
  return result;
}

/**
 * Never accepted by default: programs, scripts and active web content. A web page (`.html`) is accepted, as customers
 * send saved pages and exported reports: it is only ever downloaded, never shown in the page.
 */
const BLOCKED_EXTENSIONS = [
  'exe',
  'msi',
  'com',
  'scr',
  'bat',
  'cmd',
  'ps1',
  'vbs',
  'js',
  'jse',
  'wsf',
  'sh',
  'jar',
  'dll',
  'app',
  'dmg',
  'pkg',
  'apk',
  'svg',
  'svgz',
  'php',
  'hta',
];

/**
 * The upload policy every upload is held to: staff, customers in the portal, mail and the chat channels. Fixed
 * (decided 2026-11-30): it had a settings page, which few would ever change, so it went with its page.
 */
export const UPLOAD_POLICY: {
  /** The largest file accepted, in MB. */
  readonly maxFileSizeMb: number;
  /** The most files one record (a message, a note, a ticket, a company) holds. */
  readonly maxFiles: number;
  /** Lower-case extensions never accepted. */
  readonly blockedExtensions: readonly string[];
} = {
  maxFileSizeMb: 20,
  maxFiles: 10,
  blockedExtensions: BLOCKED_EXTENSIONS,
};

export type UploadPolicy = typeof UPLOAD_POLICY;

const attachmentError = (
  reason: 'FILE_NOT_ATTACHABLE' | 'TOO_MANY_ATTACHMENTS',
  message: string,
  fileIds: readonly string[],
) =>
  new ApiError({
    status: 'INVALID_ARGUMENT',
    reason,
    domain: 'support',
    message,
    fieldViolations: [{ field: 'fileIds', reason, description: message }],
    metadata: { fileIds: [...fileIds] },
  });

/**
 * Attaches the caller's own unattached uploads to a record, in the caller's transaction: each must exist, be the
 * caller's, not be attached yet nor expired; with the files already there they may not exceed the policy's
 * `maxFiles`. `FILE_NOT_ATTACHABLE` (`metadata.fileIds`: the ones that cannot be attached) or `TOO_MANY_ATTACHMENTS` (400,
 * under `fileIds`) otherwise, and nothing is attached.
 */
export async function attachFiles(
  connection: DatabaseConnection,
  input: {
    readonly fileIds: readonly string[] | undefined;
    readonly ownerType: FileOwner;
    readonly ownerId: string;
    readonly actorId: string;
    readonly now?: Date;
    /**
     * Whether the files the record already holds count towards `maxFiles`: true for an entry or a ticket, whose
     * files are one set; false for a company, where `maxFiles` limits each batch.
     */
    readonly countHeld?: boolean;
  },
): Promise<number> {
  const ids = [...new Set(input.fileIds ?? [])];
  if (!ids.length) return 0;
  const now = input.now ?? new Date();
  const policy = UPLOAD_POLICY;
  const already =
    input.countHeld === false
      ? []
      : await connection.query
          .selectFrom(FILES_COLLECTION)
          .select('id')
          .where('ownerType', '=', input.ownerType)
          .where('ownerId', '=', input.ownerId)
          .execute();
  if (already.length + ids.length > policy.maxFiles)
    throw attachmentError(
      'TOO_MANY_ATTACHMENTS',
      `At most ${policy.maxFiles} files can be attached here.`,
      ids,
    );
  const named = ids.filter(isFileId);
  const rows = named.length
    ? await connection.query
        .selectFrom(FILES_COLLECTION)
        .select(['id', 'uploadedById', 'ownerType', 'createdAt'])
        .where('id', 'in', named)
        .execute()
    : [];
  const oldest = now.getTime() - UNATTACHED_RETENTION_HOURS * 3600_000;
  const usable = rows.filter(
    (row) =>
      str(row.uploadedById) === input.actorId &&
      !row.ownerType &&
      (toDate(row.createdAt)?.getTime() ?? 0) >= oldest,
  );
  if (usable.length !== ids.length) {
    const ok = new Set(usable.map((row) => str(row.id)));
    throw attachmentError(
      'FILE_NOT_ATTACHABLE',
      'A file does not exist, is not your upload, is already attached or has expired: upload it again.',
      ids.filter((id) => !ok.has(id)),
    );
  }
  const result = await connection.query
    .updateTable(FILES_COLLECTION)
    .set({
      ownerType: input.ownerType,
      ownerId: input.ownerId,
      attachedAt: now,
      updatedAt: now,
    })
    .where('id', 'in', ids)
    .where('ownerType', 'is', null)
    .execute();
  if (Number(result.updatedCount ?? 0) !== ids.length)
    throw attachmentError(
      'FILE_NOT_ATTACHABLE',
      'A file was attached elsewhere meanwhile.',
      ids,
    );
  return ids.length;
}

/** A file as another platform takes it: its name, type and bytes. */
export interface FileContent {
  readonly id: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}

/**
 * The caller's own unattached uploads, as `attachFiles` would take them, without attaching them: what a new issue on
 * another platform sends before the task that keeps them is written. `FILE_NOT_ATTACHABLE` otherwise.
 */
export async function attachableFiles(
  connection: DatabaseConnection,
  fileIds: readonly string[],
  actorId: string,
  now: Date = new Date(),
): Promise<readonly Row[]> {
  const ids = [...new Set(fileIds)];
  if (!ids.length) return [];
  const named = ids.filter(isFileId);
  const rows = named.length
    ? await connection.query
        .selectFrom(FILES_COLLECTION)
        .selectAll()
        .where('id', 'in', named)
        .execute()
    : [];
  const oldest = now.getTime() - UNATTACHED_RETENTION_HOURS * 3600_000;
  const usable = (rows as Row[]).filter(
    (row) =>
      str(row.uploadedById) === actorId &&
      !row.ownerType &&
      (toDate(row.createdAt)?.getTime() ?? 0) >= oldest,
  );
  if (usable.length !== ids.length) {
    const ok = new Set(usable.map((row) => str(row.id)));
    throw attachmentError(
      'FILE_NOT_ATTACHABLE',
      'A file does not exist, is not your upload, is already attached or has expired: upload it again.',
      ids.filter((id) => !ok.has(id)),
    );
  }
  // In the order they were given, which the database does not keep: a platform attaches them in that order.
  return [...usable].sort(
    (a, b) => ids.indexOf(str(a.id)) - ids.indexOf(str(b.id)),
  );
}

/** The bytes of these files, read from the disk; nothing when the disk is not there. */
export async function fileContents(
  rows: readonly Row[],
): Promise<readonly FileContent[]> {
  const disk = filesRuntime.current?.disk();
  if (!disk) return [];
  const read: FileContent[] = [];
  for (const row of rows) {
    const chunks: Uint8Array[] = [];
    for await (const chunk of await disk.getStream(str(row.key)))
      chunks.push(chunk as Uint8Array);
    read.push({
      id: str(row.id),
      filename: str(row.filename),
      mimeType: str(row.mimeType) || 'application/octet-stream',
      bytes: Buffer.concat(chunks),
    });
  }
  return read;
}

/**
 * Gives a record's files back to their uploaders, unattached, so they expire unless attached again, as
 * deleting the record does.
 */
export async function detachFiles(
  connection: DatabaseConnection,
  ownerType: FileOwner,
  ownerId: string,
  keep: readonly string[],
): Promise<void> {
  let query = connection.query
    .updateTable(FILES_COLLECTION)
    .set({
      ownerType: null,
      ownerId: null,
      attachedAt: null,
      // The retention restarts: the uploader has a day to attach it again.
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .where('ownerType', '=', ownerType)
    .where('ownerId', '=', ownerId);
  if (keep.length) query = query.where('id', 'not in', [...keep]);
  await query.execute();
}

/** Deletes files for good: their rows, then their objects (an object that cannot be deleted is logged and left). */
export async function deleteFiles(
  connection: DatabaseConnection,
  rows: readonly Row[],
  warn?: (message: string, details: Record<string, unknown>) => void,
): Promise<number> {
  if (!rows.length) return 0;
  await connection.query
    .deleteFrom(FILES_COLLECTION)
    .where(
      'id',
      'in',
      rows.map((row) => str(row.id)),
    )
    .execute();
  const disk = filesRuntime.current?.disk();
  for (const row of rows)
    try {
      await disk?.delete(str(row.key));
    } catch (error) {
      warn?.('A file object could not be deleted.', {
        fileId: str(row.id),
        error: error instanceof Error ? error.message : String(error),
      });
    }
  return rows.length;
}

/** Deletes the uploads nobody attached within the retention. */
export async function cleanupUnattached(
  connection: DatabaseConnection,
  now: Date = new Date(),
  warn?: (message: string, details: Record<string, unknown>) => void,
): Promise<number> {
  const rows = await connection.query
    .selectFrom(FILES_COLLECTION)
    .select(['id', 'key'])
    .where('ownerType', 'is', null)
    .where(
      'createdAt',
      '<',
      new Date(now.getTime() - UNATTACHED_RETENTION_HOURS * 3600_000),
    )
    .limit(1000)
    .execute();
  return deleteFiles(connection, rows, warn);
}

// Checking what was uploaded.

const EXECUTABLE = [
  [0x4d, 0x5a], // MZ: Windows executables
  [0x7f, 0x45, 0x4c, 0x46], // ELF
  [0xfe, 0xed, 0xfa, 0xce],
  [0xfe, 0xed, 0xfa, 0xcf],
  [0xcf, 0xfa, 0xed, 0xfe],
  [0xce, 0xfa, 0xed, 0xfe], // Mach-O
  [0x23, 0x21], // #! scripts
] as const;

/** What the bytes of a file claiming one of these extensions must start with. */
const SIGNATURES: Readonly<Record<string, readonly (readonly number[])[]>> = {
  png: [[0x89, 0x50, 0x4e, 0x47]],
  jpg: [[0xff, 0xd8, 0xff]],
  jpeg: [[0xff, 0xd8, 0xff]],
  gif: [[0x47, 0x49, 0x46, 0x38]],
  bmp: [[0x42, 0x4d]],
  webp: [[0x52, 0x49, 0x46, 0x46]],
  pdf: [[0x25, 0x50, 0x44, 0x46]],
  zip: [[0x50, 0x4b]],
  docx: [[0x50, 0x4b]],
  xlsx: [[0x50, 0x4b]],
  pptx: [[0x50, 0x4b]],
};

const startsWith = (bytes: Uint8Array, signature: readonly number[]) =>
  signature.every((byte, index) => bytes[index] === byte);

async function headOf(disk: FilesDisk, key: string): Promise<Uint8Array> {
  const stream = await disk.getStream(key);
  try {
    for await (const chunk of stream) {
      const bytes =
        chunk instanceof Uint8Array ? chunk : Buffer.from(String(chunk));
      return bytes.subarray(0, 16);
    }
    return new Uint8Array();
  } finally {
    stream.destroy();
  }
}

/**
 * Why an upload is refused under the policy, or null: a blocked extension, too large, an executable whatever its
 * name, or bytes that are not what the extension claims for the types the inbox previews (images, PDF, Office).
 */
export async function uploadRefusal(
  row: Row,
  policy: UploadPolicy,
): Promise<{ reason: string; message: string } | null> {
  const disk = filesRuntime.current?.disk();
  return refusalOf(
    { ext: str(row.ext), size: Number(row.size) },
    policy,
    async () => (disk ? headOf(disk, str(row.key)) : null),
  );
}

const extensionOf = (name: string): string =>
  /\.([A-Za-z0-9]{1,16})$/u.exec(name)?.[1] ?? '';

/** The same for a file not stored yet, told from the request's own bytes. */
export async function fileRefusal(
  file: File,
  policy: UploadPolicy,
): Promise<{ reason: string; message: string } | null> {
  return refusalOf(
    { ext: extensionOf(file.name), size: file.size },
    policy,
    async () => new Uint8Array(await file.slice(0, 16).arrayBuffer()),
  );
}

async function refusalOf(
  file: { readonly ext: string; readonly size: number },
  policy: UploadPolicy,
  readHead: () => Promise<Uint8Array | null>,
): Promise<{ reason: string; message: string } | null> {
  const ext = file.ext.toLowerCase();
  if (policy.blockedExtensions.includes(ext))
    return {
      reason: 'FILE_TYPE_BLOCKED',
      message: `Files of type .${ext} cannot be uploaded.`,
    };
  if (file.size > policy.maxFileSizeMb * 1024 * 1024)
    return {
      reason: 'FILE_TOO_LARGE',
      message: `A file can be at most ${policy.maxFileSizeMb} MB.`,
    };
  const head = await readHead();
  if (!head) return null;
  if (EXECUTABLE.some((signature) => startsWith(head, signature)))
    return {
      reason: 'FILE_TYPE_BLOCKED',
      message: 'Programs and scripts cannot be uploaded.',
    };
  const expected = SIGNATURES[ext];
  if (expected && !expected.some((signature) => startsWith(head, signature)))
    return {
      reason: 'FILE_TYPE_MISMATCH',
      message: `The file is not the .${ext} its name says.`,
    };
  return null;
}

/** Stores a logo the application made itself, as uploading one and setting it does: the company's until it is removed. */
export async function storeCompanyLogo(
  connection: DatabaseConnection,
  company: { readonly id: string; readonly shortName: string },
  png: Uint8Array,
  actorId: string,
  at: Date,
): Promise<void> {
  const disk = filesRuntime.current?.disk();
  if (!disk) throw new Error('No disk is available to store a logo.');
  const id = randomUUID();
  const key = `objects/${id}.png`;
  await disk.put(key, png);
  await connection.query
    .insertInto(FILES_COLLECTION)
    .values({
      id,
      disk: FILES_DISK,
      key,
      filename: `${company.shortName}.png`,
      ext: 'png',
      mimeType: 'image/png',
      size: png.length,
      createdAt: at,
      updatedAt: at,
      uploadedById: actorId,
      ownerType: 'companyLogo',
      ownerId: company.id,
      attachedAt: at,
    })
    .execute();
  await connection.query
    .updateTable('companies')
    .set({ logoFileId: id })
    .where('id', '=', company.id)
    .execute();
}
