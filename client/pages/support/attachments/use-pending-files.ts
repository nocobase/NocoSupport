import { useService } from '@nocobase/app-client';
import { clientFileRepositoryManagerToken } from '@nocobase/app-plugin-file/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { reasonOf, statusOf } from '../errors.js';
import { extensionOf, formatSize, useAttachmentLocale } from './format.js';
import { useUploadPolicy } from './policy.js';
import {
  type AttachedFile,
  operationKey,
  type UploadKind,
  type UploadPolicy,
  UPLOADS_RESOURCE,
} from './types.js';

// The files waiting to go with one send (attachments design §3.1): each uploads as soon as it is added, through the
// File Repository's `supportFiles` uploads (the caller's own until a send attaches them). The policy is checked first
// so a file bound to be refused never uploads; the server checks again. Removing a file before sending aborts its
// upload or deletes the caller's own upload (best effort: the server's cleanup collects what is left after a day).

export type PendingStatus = 'uploading' | 'done' | 'failed';

export interface PendingFile {
  readonly key: string;
  readonly name: string;
  readonly size: number;
  readonly status: PendingStatus;
  readonly record?: AttachedFile;
  /** Why it failed, in words. */
  readonly reason?: string;
  readonly retryable?: boolean;
  /** Already saved on the record (an approval draft's files): removing it only drops it from the set. */
  readonly kept?: boolean;
  readonly file?: File;
}

/** A file the policy refused before it uploaded: named under the list until the next add or send. */
export interface NotAdded {
  readonly name: string;
  readonly reason: string;
}

export interface PendingFiles {
  readonly items: readonly PendingFile[];
  readonly policy: UploadPolicy | undefined;
  readonly policyFailed: boolean;
  readonly notAdded: readonly NotAdded[];
  /** Files beyond the policy's count, left out of the last add. */
  readonly overflow: number;
  readonly ids: readonly string[];
  readonly uploading: number;
  readonly failed: number;
  /** Something uploads or failed: a send waits (I7). */
  readonly blocking: boolean;
  readonly locked: boolean;
  /** One line for the live region: the last upload's result, or a change of audience. */
  readonly announcement: string;
  readonly add: (files: readonly File[]) => void;
  /** Adds files as `add` does, answering each it took once uploaded, to be used where it stands; nothing when it failed. */
  readonly addAll: (
    files: readonly File[],
  ) => readonly Promise<AttachedFile | undefined>[];
  readonly retry: (key: string) => void;
  readonly remove: (key: string) => void;
  /** After a successful send: the files went with it. */
  readonly clear: () => void;
  /** Drops every file, deleting the caller's own uploads (a discarded form). */
  readonly discard: () => void;
  /** The send named files it could not attach (`FILE_NOT_ATTACHABLE`). */
  /** The send named files it could not attach (`FILE_NOT_ATTACHABLE`), or another final refusal with its words. */
  readonly markNotAttachable: (
    fileIds: readonly string[],
    reason?: string,
  ) => void;
  readonly setLocked: (locked: boolean) => void;
  readonly announce: (text: string) => void;
  /** Starts again from these files (a record loaded after the form mounted). */
  readonly reset: (files: readonly AttachedFile[], kept?: boolean) => void;
  /** Drops files that went onto their record by themselves (a company's), without deleting anything. */
  readonly release: (keys: readonly string[]) => void;
}

let sequence = 0;
const nextKey = (): string => {
  sequence += 1;
  return `pending-${sequence}`;
};

function doneItem(record: AttachedFile, kept = false): PendingFile {
  return {
    key: nextKey(),
    name: record.filename,
    size: record.size,
    status: 'done',
    record,
    kept,
  };
}

/** What a refused upload says, and whether trying again could help (design §5). */
function uploadFailure(
  error: unknown,
  t: (key: string, options?: Record<string, unknown>) => string,
  maxSize: string | undefined,
): { reason: string; retryable: boolean; session: boolean } {
  const status = statusOf(error);
  const reason = reasonOf(error);
  if (
    status === 413 ||
    reason === 'FILE_TOO_LARGE' ||
    reason === 'BODY_TOO_LARGE'
  )
    return {
      reason: maxSize
        ? t('attachments.reason.tooLarge', { size: maxSize })
        : t('attachments.reason.tooLargeUnknown'),
      retryable: false,
      session: false,
    };
  if (
    status === 415 ||
    reason === 'FILE_TYPE_BLOCKED' ||
    reason === 'FILE_TYPE_MISMATCH' ||
    reason === 'UNSUPPORTED_MEDIA_TYPE'
  )
    return {
      reason: t('attachments.reason.blocked'),
      retryable: false,
      session: false,
    };
  if (
    reason === 'INVALID_FILE' ||
    reason === 'INVALID_FILES' ||
    reason === 'INVALID_MULTIPART'
  )
    return {
      reason: t('attachments.reason.unreadable'),
      retryable: false,
      session: false,
    };
  if (status === 401)
    return {
      reason: t('attachments.reason.failed'),
      retryable: true,
      session: true,
    };
  if (status === 403)
    return {
      reason: t('attachments.reason.forbidden'),
      retryable: false,
      session: false,
    };
  if (status !== undefined && status < 500)
    return {
      reason: t('attachments.reason.failed'),
      retryable: false,
      session: false,
    };
  return {
    reason: t('attachments.reason.failed'),
    retryable: true,
    session: false,
  };
}

export function usePendingFiles({
  kind,
  initial = [],
  keptInitial = false,
  uploadOne,
  onSessionExpired,
  onChange,
}: {
  readonly kind: UploadKind;
  /** Files to start with: a restored draft's uploads, or an approval draft's saved files. */
  readonly initial?: readonly AttachedFile[];
  /** The initial files are saved on the record (removing only drops them). */
  readonly keptInitial?: boolean;
  /**
   * Uploads a file another way than the `supportFiles` uploads (an approval's go to the approvals plugin): nothing is
   * deleted when it is removed, as whoever took it clears what is never used. Keep it stable between renders.
   */
  readonly uploadOne?: (file: File) => Promise<AttachedFile>;
  readonly onSessionExpired?: () => void;
  /** Every change of the done files, such as for a draft store. */
  readonly onChange?: (files: readonly AttachedFile[]) => void;
}): PendingFiles {
  const { t } = useTranslation();
  const locale = useAttachmentLocale();
  const manager = useService(clientFileRepositoryManagerToken);
  const repository = useMemo(
    () => manager.repository(UPLOADS_RESOURCE),
    [manager],
  );
  const { policy, failed: policyFailed } = useUploadPolicy(kind);
  const [items, setItems] = useState<readonly PendingFile[]>(() =>
    initial.map((record) => doneItem(record, keptInitial)),
  );
  const [notAdded, setNotAdded] = useState<readonly NotAdded[]>([]);
  const [overflow, setOverflow] = useState(0);
  const [locked, setLocked] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const controllersRef = useRef(new Map<string, AbortController>());
  const itemsRef = useRef(items);
  const onChangeRef = useRef(onChange);
  const sessionRef = useRef(onSessionExpired);
  useEffect(() => {
    itemsRef.current = items;
    onChangeRef.current = onChange;
    sessionRef.current = onSessionExpired;
  });
  const maxSize = policy ? formatSize(policy.maxFileSize, locale) : undefined;

  // Leaving the page aborts what is still uploading; done uploads stay with the draft (design §3.1).
  useEffect(() => {
    const running = controllersRef.current;
    return () => {
      for (const controller of running.values()) controller.abort();
    };
  }, []);

  const doneRecords = useMemo(
    () =>
      items.flatMap((item) =>
        item.status === 'done' && item.record ? [item.record] : [],
      ),
    [items],
  );
  const firstRenderRef = useRef(true);
  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    onChangeRef.current?.(doneRecords);
  }, [doneRecords]);

  const upload = useCallback(
    (key: string, file: File): Promise<AttachedFile | undefined> => {
      const controller = new AbortController();
      controllersRef.current.set(key, controller);
      const set = (patch: Partial<PendingFile>) =>
        setItems((current) =>
          current.map((item) =>
            item.key === key ? { ...item, ...patch } : item,
          ),
        );
      set({ status: 'uploading', reason: undefined, retryable: undefined });
      const sent: Promise<unknown> = uploadOne
        ? uploadOne(file)
        : repository
            .uploadOne({ file }, { signal: controller.signal })
            .then(({ record }) => record);
      return sent.then(
        (record) => {
          controllersRef.current.delete(key);
          if (controller.signal.aborted) return undefined;
          const attached = record as AttachedFile;
          const done = { ...attached, size: Number(attached.size) };
          set({ status: 'done', record: done });
          setAnnouncement(t('attachments.uploaded', { name: file.name }));
          return done;
        },
        (error: unknown) => {
          controllersRef.current.delete(key);
          if (
            controller.signal.aborted ||
            (error instanceof Error && error.name === 'AbortError')
          )
            return undefined;
          const failure = uploadFailure(error, t, maxSize);
          if (failure.session) sessionRef.current?.();
          set({
            status: 'failed',
            reason: failure.reason,
            retryable: failure.retryable,
          });
          setAnnouncement(t('attachments.uploadFailed', { name: file.name }));
          return undefined;
        },
      );
    },
    [repository, uploadOne, t, maxSize],
  );

  const start = useCallback(
    (files: readonly File[]): readonly Promise<AttachedFile | undefined>[] => {
      if (locked || files.length === 0) return [];
      const refused: NotAdded[] = [];
      const accepted: File[] = [];
      for (const file of files) {
        const ext = extensionOf(file.name);
        if (policy && ext && policy.blockedExtensions.includes(ext))
          refused.push({
            name: file.name,
            reason: t('attachments.reason.blocked'),
          });
        else if (policy && file.size > policy.maxFileSize)
          refused.push({
            name: file.name,
            reason: t('attachments.reason.tooLarge', { size: maxSize }),
          });
        else accepted.push(file);
      }
      const room = policy
        ? Math.max(0, policy.maxFiles - itemsRef.current.length)
        : accepted.length;
      const taken = accepted.slice(0, room);
      setOverflow(accepted.length - taken.length);
      setNotAdded(refused);
      const added = taken.map((file): PendingFile => ({
        key: nextKey(),
        name: file.name,
        size: file.size,
        status: 'uploading',
        file,
      }));
      setItems((current) => [...current, ...added]);
      return added.flatMap((item) =>
        item.file ? [upload(item.key, item.file)] : [],
      );
    },
    [locked, policy, maxSize, t, upload],
  );
  const add = useCallback(
    (files: readonly File[]) => {
      void start(files);
    },
    [start],
  );

  const retry = useCallback(
    (key: string) => {
      const item = itemsRef.current.find((candidate) => candidate.key === key);
      if (!item?.file || locked) return;
      void upload(key, item.file);
    },
    [locked, upload],
  );

  const forget = useCallback(
    (item: PendingFile) => {
      controllersRef.current.get(item.key)?.abort();
      controllersRef.current.delete(item.key);
      if (item.status === 'done' && item.record && !item.kept && !uploadOne)
        void repository
          // A standard Repository write: it carries its own operation key (submission protection).
          .deleteOne({
            filter: { id: item.record.id },
            idempotencyKey: operationKey(),
          })
          .catch(() => undefined);
    },
    [repository, uploadOne],
  );

  const remove = useCallback(
    (key: string) => {
      if (locked) return;
      const item = itemsRef.current.find((candidate) => candidate.key === key);
      if (!item) return;
      forget(item);
      // At once: an add in the same event counts what is left.
      itemsRef.current = itemsRef.current.filter(
        (candidate) => candidate.key !== key,
      );
      setItems((current) =>
        current.filter((candidate) => candidate.key !== key),
      );
    },
    [forget, locked],
  );

  const clear = useCallback(() => {
    setItems([]);
    setNotAdded([]);
    setOverflow(0);
    setLocked(false);
  }, []);

  const discard = useCallback(() => {
    for (const item of itemsRef.current) forget(item);
    clear();
  }, [clear, forget]);

  const markNotAttachable = useCallback(
    (fileIds: readonly string[], reason?: string) => {
      const named = new Set(fileIds);
      // Focus goes to the first such chip's ×, on every surface that sends files (design §5, A6).
      const first = itemsRef.current.find(
        (item) =>
          item.record && (named.size === 0 || named.has(item.record.id)),
      );
      if (first)
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLElement>(
              `[data-remove-key="${CSS.escape(first.key)}"]`,
            )
            ?.focus(),
        );
      setItems((current) =>
        current.map((item) =>
          item.record && (named.size === 0 || named.has(item.record.id))
            ? {
                ...item,
                status: 'failed',
                reason: reason ?? t('attachments.reason.notAttachable'),
                retryable: false,
              }
            : item,
        ),
      );
    },
    [t],
  );

  const reset = useCallback((files: readonly AttachedFile[], kept = false) => {
    setItems(files.map((record) => doneItem(record, kept)));
    setNotAdded([]);
    setOverflow(0);
  }, []);

  const release = useCallback((keys: readonly string[]) => {
    const gone = new Set(keys);
    setItems((current) => current.filter((item) => !gone.has(item.key)));
  }, []);

  const uploading = items.filter((item) => item.status === 'uploading').length;
  const failed = items.filter((item) => item.status === 'failed').length;
  return {
    items,
    policy,
    policyFailed,
    notAdded,
    overflow,
    ids: doneRecords.map((record) => record.id),
    uploading,
    failed,
    blocking: uploading + failed > 0,
    locked,
    announcement,
    add,
    addAll: start,
    retry,
    remove,
    clear,
    discard,
    markNotAttachable,
    setLocked,
    announce: setAnnouncement,
    reset,
    release,
  };
}

/** Files older than the retention are gone on the server: a restored draft drops them (design §5). */
export function freshFiles(
  files: readonly AttachedFile[],
  retentionHours: number,
  now = Date.now(),
): { readonly kept: readonly AttachedFile[]; readonly expired: number } {
  const limit = retentionHours * 3600 * 1000;
  const kept = files.filter(
    (file) => now - new Date(file.createdAt).getTime() < limit,
  );
  return { kept, expired: files.length - kept.length };
}
