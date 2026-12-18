import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useRef, useState } from 'react';
import { inlineFileIds, withoutFiles } from '../attachments/inline-files.js';
import {
  freshFiles,
  usePendingFiles,
} from '../attachments/use-pending-files.js';
import { reasonOf, unattachableFiles } from '../errors.js';
import {
  readDraft,
  readDraftExtras,
  writeDraft,
  writeDraftExtras,
} from './drafts.js';

// The server keeps unattached uploads for one day.
const RETENTION_HOURS = 24;

type Options = Parameters<typeof usePendingFiles>[0];

function useTicketFiles(options: Options, unknownOutcome: boolean) {
  const { t } = useTranslation();
  const pending = usePendingFiles(options);
  const { setLocked } = pending;
  // An uncertain send must be repeatable with exactly the same files.
  useEffect(() => {
    setLocked(unknownOutcome);
  }, [unknownOutcome, setLocked]);

  function handleFileError(error: unknown, show: (message: string) => void) {
    switch (reasonOf(error)) {
      case 'FILE_NOT_ATTACHABLE':
        pending.markNotAttachable(unattachableFiles(error));
        return true;
      case 'TOO_MANY_ATTACHMENTS':
        show(
          t('attachments.tooManyOnSend', {
            max: pending.policy?.maxFiles ?? pending.items.length,
          }),
        );
        return true;
      default:
        return false;
    }
  }
  return { pending, handleFileError };
}

export function useNewTicketFiles(options: Options, unknownOutcome: boolean) {
  const files = useTicketFiles(options, unknownOutcome);
  const createdRef = useRef(false);
  const discardRef = useRef(files.pending.discard);
  useEffect(() => {
    discardRef.current = files.pending.discard;
  });
  useEffect(
    () => () => {
      if (!createdRef.current) discardRef.current();
    },
    [],
  );
  function descriptionFiles(description: string) {
    const inline = inlineFileIds(description);
    const fileIds = files.pending.ids.filter((id) => inline.has(id));
    return fileIds.length ? { fileIds } : {};
  }
  return { ...files, createdRef, descriptionFiles };
}

// Mounted per ticket. Portal and staff may open the same ticket in one session.
export function useReplyDraft(
  kind: 'portal' | 'staff',
  userId: string | undefined,
  ticketId: string,
  unknownOutcome: boolean,
  onSessionExpired: () => void,
) {
  const key = kind === 'portal' ? `portal:${ticketId}` : ticketId;
  // oxlint-disable-next-line react/hook-use-state -- Keep the snapshot for this mount.
  const [restored] = useState(() => {
    const extras = readDraftExtras(userId, key);
    const fresh = freshFiles(extras.files ?? [], RETENTION_HOURS);
    return { mode: extras.mode, files: fresh.kept, expired: fresh.expired };
  });
  const [text, setText] = useState(() =>
    withoutFiles(readDraft(userId, key), restored.files).trim(),
  );
  const { pending, handleFileError } = useTicketFiles(
    {
      kind,
      initial: restored.files,
      onSessionExpired,
      onChange: (files) => writeDraftExtras(userId, key, { files }),
    },
    unknownOutcome,
  );
  useEffect(() => {
    writeDraft(userId, key, text);
  }, [userId, key, text]);

  // When checking or retrying an earlier send, keep words edited in the meantime.
  function clearSent(clearText: boolean) {
    if (clearText) {
      setText('');
      writeDraft(userId, key, '');
    }
    pending.clear();
    writeDraftExtras(userId, key, { files: [] });
  }
  return { restored, text, setText, pending, handleFileError, clearSent };
}

export function matchesReply(
  input: { fileIds?: readonly string[]; content: string },
  entry: { files?: readonly { id: string }[] | null; content?: string | null },
) {
  return input.fileIds?.length
    ? input.fileIds.every((id) => entry.files?.some((file) => file.id === id))
    : entry.content === input.content;
}
