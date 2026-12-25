import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { PaperclipIcon, UploadIcon } from 'lucide-react';
import {
  type ClipboardEvent,
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useOutletContext } from 'react-router';

import {
  type AttachmentFile,
  AttachmentPanel,
} from '#components/attachment-list';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import { Skeleton } from '#components/ui/skeleton';
import { useListData } from '#hooks/use-list-data';

import { AttachFilesField } from '../../attachments/attach-files-field.js';
import { useFileDrop } from '../../attachments/drop.js';
import { useFileDownload, useFilePreview } from '../../attachments/download.js';
import {
  formatSize,
  toAttachmentFile,
  useAttachmentLabels,
  useAttachmentLocale,
} from '../../attachments/format.js';
import { type AttachedFile, operationKey } from '../../attachments/types.js';
import { usePendingFiles } from '../../attachments/use-pending-files.js';
import { isUncertain, reasonOf, statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import type { CompanyPageOutletContext } from '../../types.js';

interface CompanyFiles {
  readonly files: AttachedFile[];
  readonly can: { readonly update: boolean };
}

/**
 * Tab `attachments` of a company's page (attachments design §3.8): the company's own files, staff only. With files
 * (or uploads under way) the UI Library panel lists them and takes more by Upload, paste or drop; without, `Empty` like
 * the sibling tabs. An upload is added to the company as soon as it finishes; removing one asks first.
 */
export default function CompanyAttachmentsTab(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const locale = useAttachmentLocale();
  const { company, reportFiles } = useOutletContext<CompanyPageOutletContext>();
  const path = `companies/${encodeURIComponent(company.id)}/files`;
  const request = useListData<{ data: CompanyFiles }>(path, {
    keepPreviousData: true,
  });
  const { reload } = request;
  const loaded = request.data?.data;
  const [denied, setDenied] = useState(false);
  const [session, setSession] = useState(false);
  const canUpdate = Boolean(loaded?.can.update) && !denied;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const uploadRef = useRef<HTMLButtonElement>(null);
  // After a removal: the id of the file whose × takes the focus, or '' for Upload; applied once the list has re-read.
  const focusAfterRef = useRef<string | null>(null);

  useEffect(() => {
    if (loaded) reportFiles(loaded.files.length);
  }, [loaded, reportFiles]);

  // The uploads of one pick, drop or paste go onto the company together once none is still uploading: one request
  // and one toast "Added N attachments" (design I-11). `attachRef` is set below, once `attach` exists.
  const attachRef = useRef<() => void>(() => undefined);
  const pending = usePendingFiles({
    kind: 'staff',
    onSessionExpired: () => setSession(true),
    onChange: () => attachRef.current(),
  });
  const drop = useFileDrop(pending);

  // A finished upload goes onto the company at once, with its own operation key, kept for a retry of the same ids.
  const keysRef = useRef(new Map<string, string>());
  const attachingRef = useRef(new Set<string>());
  // The files sent together whose answer was lost, by each file: ↻ on one sends them all again, as the server knows them.
  const batchesRef = useRef(new Map<string, readonly string[]>());
  const [notAdded, setNotAdded] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const forbid = useCallback(() => {
    setDenied(true);
    toaster.show({ type: 'error', title: t('attachments.company.forbidden') });
    requestAnimationFrame(() => headingRef.current?.focus());
  }, [t, toaster]);
  // Every id is sent once at a time: uploads finishing one after another must not resend one already on its way,
  // which the server would refuse (and with it the whole batch).
  const sentIdsRef = useRef(new Set<string>());
  const attach = useCallback(
    async (ids: readonly string[]) => {
      const key = ids.join(',');
      if (attachingRef.current.has(key)) return;
      attachingRef.current.add(key);
      for (const id of ids) sentIdsRef.current.add(id);
      const operation = keysRef.current.get(key) ?? operationKey();
      keysRef.current.set(key, operation);
      try {
        const { data } = await api.request<{ data: AttachedFile[] }>({
          path,
          method: 'POST',
          headers: { 'Idempotency-Key': operation },
          json: { fileIds: ids },
        });
        keysRef.current.delete(key);
        for (const id of ids) batchesRef.current.delete(id);
        setNotAdded((current) => {
          const next = new Set(current);
          for (const id of ids) next.delete(id);
          return next;
        });
        toaster.show({
          type: 'success',
          title: t('attachments.company.added', { count: data.length }),
        });
        reload();
      } catch (error: unknown) {
        const status = statusOf(error);
        if (reasonOf(error) === 'FILE_NOT_ATTACHABLE')
          pending.markNotAttachable(ids);
        // More than one batch may take: final, said with the limit, no ↻ that could never succeed (B3).
        else if (reasonOf(error) === 'TOO_MANY_ATTACHMENTS')
          pending.markNotAttachable(
            ids,
            t('attachments.reason.tooMany', {
              max: pending.policy?.maxFiles ?? ids.length,
            }),
          );
        else if (status === 401) setSession(true);
        else if (status === 403) forbid();
        else {
          // A 5xx or a lost answer: the chip offers ↻, which repeats the same ids with the same key.
          setNotAdded((current) => new Set([...current, ...ids]));
          if (isUncertain(error)) {
            for (const id of ids) batchesRef.current.set(id, ids);
            reload();
          }
        }
        // Not added: ↻ may send them again.
        for (const id of ids) sentIdsRef.current.delete(id);
      } finally {
        attachingRef.current.delete(key);
      }
    },
    [api, forbid, path, pending, reload, t, toaster],
  );

  const onCompany = useMemo(
    () => new Set((loaded?.files ?? []).map((file) => file.id)),
    [loaded],
  );
  // Uploads that finished and are neither on the company nor refused yet.
  const stateRef = useRef({ onCompany, notAdded, items: pending.items });
  useEffect(() => {
    stateRef.current = { onCompany, notAdded, items: pending.items };
    attachRef.current = () => {
      const { items } = stateRef.current;
      if (items.some((item) => item.status === 'uploading')) return;
      const fresh = items.flatMap((item) =>
        item.status === 'done' &&
        item.record &&
        !stateRef.current.onCompany.has(item.record.id) &&
        !stateRef.current.notAdded.has(item.record.id) &&
        !sentIdsRef.current.has(item.record.id)
          ? [item.record.id]
          : [],
      );
      if (fresh.length > 0) void attach(fresh);
    };
  });
  // The last upload of a batch may fail rather than finish: the others go on once nothing is uploading.
  const uploading = pending.uploading;
  useEffect(() => {
    if (uploading === 0) attachRef.current();
  }, [uploading]);
  // Once on the company, they leave the pending list.
  const { release } = pending;
  const landedKey = pending.items
    .filter((item) => item.record && onCompany.has(item.record.id))
    .map((item) => item.key)
    .join(',');
  useEffect(() => {
    if (landedKey) release(landedKey.split(','));
  }, [landedKey, release]);

  // An upload whose adding failed shows as a failed chip with ↻ (design §5).
  const pendingView = {
    ...pending,
    items: pending.items.map((item) =>
      item.record && notAdded.has(item.record.id)
        ? {
            ...item,
            status: 'failed' as const,
            reason: t('attachments.reason.notAdded'),
            retryable: true,
          }
        : item,
    ),
    retry: (key: string) => {
      const item = pending.items.find((candidate) => candidate.key === key);
      if (item?.record && notAdded.has(item.record.id))
        void attach(batchesRef.current.get(item.record.id) ?? [item.record.id]);
      else pending.retry(key);
    },
  };

  const files = useMemo(() => loaded?.files ?? [], [loaded]);
  const shown = useMemo(
    () => files.map((file) => toAttachmentFile(file, canUpdate)),
    [files, canUpdate],
  );
  const download = useFileDownload();
  const [previewing, setPreviewing] = useState<readonly AttachedFile[]>([]);
  const preview = useFilePreview(previewing);
  const labels = useAttachmentLabels();

  const removeFile = async (
    file: AttachmentFile,
  ): Promise<void | { readonly error: ReactNode }> => {
    const index = files.findIndex((item) => item.id === file.id);
    try {
      await api.request({
        path: `${path}/${encodeURIComponent(file.id)}`,
        method: 'DELETE',
      });
      toaster.show({
        type: 'success',
        title: t('attachments.company.removed', { name: file.name }),
      });
    } catch (error: unknown) {
      const status = statusOf(error);
      if (status === 401) return { error: <SessionExpiredAlert inline /> };
      if (status === 404)
        toaster.show({ type: 'info', title: t('attachments.company.gone') });
      else if (status === 403) {
        forbid();
        return;
      } else if (isUncertain(error) && status === undefined)
        toaster.show({
          type: 'info',
          title: t('attachments.company.removeUnknown'),
        });
      else
        return {
          error: (
            <p role='alert' className='text-sm text-destructive'>
              {t('attachments.company.removeFailed')}
            </p>
          ),
        };
    }
    reload();
    // Focus to the next file's ×, else the previous, else Upload once the list shows the change (A6).
    const next = files[index + 1] ?? files[index - 1];
    focusAfterRef.current = next ? next.id : '';
  };

  useEffect(() => {
    const id = focusAfterRef.current;
    if (id === null) return;
    focusAfterRef.current = null;
    // By the file's id: two files may share a name (S18).
    const byName = id
      ? document.querySelector<HTMLElement>(
          `[data-slot="attachment-panel"] [data-remove-id="${CSS.escape(id)}"]`,
        )
      : null;
    const panelUpload = [
      ...document.querySelectorAll<HTMLElement>(
        '[data-slot="attachment-panel"] button',
      ),
    ].find((button) => button.textContent?.trim() === labels.upload);
    (byName ?? uploadRef.current ?? panelUpload)?.focus();
  }, [files, labels]);

  const onPaste = (event: ClipboardEvent<HTMLElement>): void => {
    if (!canUpdate) return;
    const pasted = [...event.clipboardData.files];
    if (pasted.length === 0) return;
    event.preventDefault();
    pending.add(pasted);
  };

  const heading = (
    <h2 ref={headingRef} tabIndex={-1} className='sr-only outline-none'>
      {t('companies.tabs.attachments')}
    </h2>
  );

  if (request.error && !loaded)
    return (
      <div className='flex flex-col gap-4'>
        {heading}
        <LoadError error={request.error} onRetry={reload} />
      </div>
    );
  if (!loaded)
    return (
      <div
        role='status'
        aria-label={t('status.loading')}
        className='flex flex-wrap gap-2 rounded-lg border p-4'
      >
        <Skeleton className='h-8 w-48' />
        <Skeleton className='h-8 w-40' />
      </div>
    );

  const policyHint = pending.policy
    ? t('attachments.policyCompany', {
        size: formatSize(pending.policy.maxFileSize, locale),
      })
    : undefined;
  const pendingSlot =
    pending.items.length > 0 ||
    pending.notAdded.length > 0 ||
    pending.overflow > 0 ? (
      <AttachFilesField pending={pendingView} hideButton />
    ) : null;

  return (
    <div className='flex flex-col gap-4'>
      {heading}
      {/* A failed refresh keeps the files it could not refresh, so it has to say so. */}
      {request.error ? (
        <LoadError error={request.error} onRetry={reload} />
      ) : null}
      {session ? <SessionExpiredAlert inline /> : null}
      {denied ? (
        <Alert>
          <AlertDescription>
            {t('attachments.company.forbidden')}
          </AlertDescription>
        </Alert>
      ) : null}
      {files.length === 0 && pending.items.length === 0 ? (
        <Empty
          className='min-h-48 border border-dashed data-dragging:border-primary'
          data-dragging={drop.dragging ? true : undefined}
          tabIndex={canUpdate ? 0 : undefined}
          onPaste={onPaste}
          {...(canUpdate ? drop.handlers : {})}
        >
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <PaperclipIcon />
            </EmptyMedia>
            <EmptyTitle>{t('attachments.company.emptyTitle')}</EmptyTitle>
            <EmptyDescription>
              {canUpdate
                ? t('attachments.company.emptyEditor')
                : t('attachments.company.emptyReader')}
            </EmptyDescription>
          </EmptyHeader>
          {canUpdate ? (
            <EmptyContent>
              <UploadButton
                buttonRef={uploadRef}
                onFiles={(picked) => pending.add(picked)}
              />
              {pendingSlot}
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <AttachmentPanel
          files={shown}
          locale={locale}
          labels={labels}
          hint={policyHint}
          uploading={[]}
          pending={pendingSlot}
          onUpload={
            canUpdate ? (picked) => pending.add([...picked]) : undefined
          }
          onRemove={canUpdate ? removeFile : undefined}
          onPreview={(previewed, index) => {
            const byId = new Map(files.map((file) => [file.id, file]));
            setPreviewing(
              previewed.flatMap((item) => {
                const file = byId.get(item.id);
                return file ? [file] : [];
              }),
            );
            preview.open(index);
          }}
          onDownload={(file) =>
            download({ filename: file.name, contentUrl: file.downloadUrl })
          }
        />
      )}
      {preview.dialog}
      <p className='sr-only' aria-live='polite'>
        {pending.announcement}
      </p>
    </div>
  );
}

/** Upload in the empty state: the native picker, several files at once. */
function UploadButton({
  buttonRef,
  onFiles,
}: {
  readonly buttonRef: React.RefObject<HTMLButtonElement | null>;
  readonly onFiles: (files: File[]) => void;
}): ReactElement {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button ref={buttonRef} onClick={() => inputRef.current?.click()}>
        <UploadIcon data-icon='inline-start' />
        {t('attachments.labels.upload')}
      </Button>
      <input
        ref={inputRef}
        type='file'
        multiple
        hidden
        tabIndex={-1}
        data-testid='company-files-input'
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])]);
          event.target.value = '';
        }}
      />
    </>
  );
}
