import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useId, useRef, useState } from 'react';

import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';

import {
  DescriptionEditor,
  type DescriptionEditorHandle,
} from '../../attachments/lazy-description-editor.js';
import { reasonOf, statusOf } from '../../errors.js';
import { UnknownOutcome } from '../../unknown-outcome.js';
import { usePendingOutcome } from '../../use-pending-outcome.js';
import type { Entry } from '../types.js';

type Failure = 'sessionExpired' | 'denied' | 'gone' | 'empty' | 'failed';

/** An internal note's text, being corrected in place by its author. Its files stay as they are. */
export function NoteEditor({
  ticketId,
  entry,
  onSaved,
  onCancel,
}: {
  readonly ticketId: string;
  readonly entry: Entry;
  readonly onSaved: (entry: Entry) => void;
  readonly onCancel: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { session } = useAuthentication();
  const id = useId();
  const [text, setText] = useState(entry.content ?? '');
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<Failure>();
  const outcome = usePendingOutcome<{ content: string }>(
    `${session?.user.id}:support:ticket-note:${entry.id}`,
  );
  const path = `tickets/${encodeURIComponent(ticketId)}/entries`;
  // Opened to be written in.
  const editorRef = useRef<DescriptionEditorHandle>(null);
  // A block, not an expression: what focusing answers is not a cleanup, and React calling it on closing broke the page.
  useEffect(() => {
    editorRef.current?.focus();
  }, []);

  async function save(again?: { content: string }): Promise<void> {
    if (saving) return;
    const json = again ?? { content: text.trim() };
    if (json.content === '' && !entry.files?.length) {
      setFailure('empty');
      return;
    }
    setFailure(undefined);
    setSaving(true);
    try {
      const result = await outcome.run(json, (key) =>
        api.request<{ data: Entry }>({
          path: `${path}/${encodeURIComponent(entry.id)}`,
          method: 'PATCH',
          headers: { 'Idempotency-Key': key },
          json,
        }),
      );
      if (result) onSaved(result.data);
    } catch (error: unknown) {
      const status = statusOf(error);
      if (status === 401) setFailure('sessionExpired');
      else if (status === 403) setFailure('denied');
      else if (status === 404) setFailure('gone');
      else if (reasonOf(error) === 'CONTENT_REQUIRED') setFailure('empty');
      else setFailure('failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className='flex flex-col gap-2'>
      <DescriptionEditor
        ref={editorRef}
        id={id}
        label={t('tickets.noteEdit.label')}
        value={text}
        onChange={setText}
        files={entry.files}
        invalid={failure === 'empty'}
        disabled={saving}
        compact
        onSubmit={() => void save()}
        onEscape={onCancel}
      />
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void save(input)}
        check={async (original) => {
          if (!original) return 'unclear';
          const { data } = await api.request<{ data: Entry[] }>({ path });
          const found = data.find((item) => item.id === entry.id);
          if (!found) return 'unclear';
          return (found.content ?? '') === original.input.content
            ? 'found'
            : 'notFound';
        }}
      />
      {failure === 'sessionExpired' ? (
        <SessionExpiredAlert inline />
      ) : failure && !(failure === 'failed' && outcome.unknown) ? (
        <Alert variant='destructive'>
          <AlertDescription>
            {t(`tickets.noteEdit.${failure}`)}
          </AlertDescription>
        </Alert>
      ) : null}
      <div className='flex justify-end gap-2'>
        <Button
          variant='outline'
          size='sm'
          disabled={saving}
          onClick={onCancel}
        >
          {t('actions.cancel')}
        </Button>
        <Button
          size='sm'
          disabled={saving || outcome.unknown}
          onClick={() => void save()}
        >
          {saving ? <Spinner data-icon='inline-start' /> : null}
          {t('tickets.noteEdit.save')}
        </Button>
      </div>
    </div>
  );
}
