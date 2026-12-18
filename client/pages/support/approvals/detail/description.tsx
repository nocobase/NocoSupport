import { useTranslation } from '@nocobase/i18n/client';
import { PencilIcon } from 'lucide-react';
import { type ReactElement, useId, useRef, useState } from 'react';

import { LongText } from '#components/long-text';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';

import {
  DescriptionEditor,
  type DescriptionEditorHandle,
} from '../../attachments/lazy-description-editor.js';
import { EntryMarkdown } from '../../attachments/entry-markdown.js';
import { useInlineSave } from '../../use-inline-save.js';
import type { ApprovalDetail } from '../types.js';

/**
 * An approval's description, edited where it is shown while its applicant may still change it (a draft, or one
 * withdrawn), as a task's is: a double-click (or the pencil at its top right) opens the rich text editor in place, with
 * Save and Cancel under it. One PATCH with the version read (`useInlineSave`). Its files stay where they are; new ones
 * are added in Edit.
 */
export function ApprovalDescription({
  approval,
  editable,
  onSaved,
  onNotFound,
}: {
  readonly approval: ApprovalDetail;
  readonly editable: boolean;
  readonly onSaved: (approval: ApprovalDetail) => void;
  readonly onNotFound: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const { saving, errors, save, clearError } = useInlineSave<ApprovalDetail>({
    path: `approvals/${encodeURIComponent(approval.id)}`,
    record: approval,
    onSaved,
    onNotFound,
    fieldMessage: () => t('support.tooLong', { max: 30000 }),
  });
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const editorRef = useRef<DescriptionEditorHandle>(null);
  const editorId = useId();
  const description = approval.description ?? '';

  function open(): void {
    setValue(description);
    setEditing(true);
    requestAnimationFrame(() => editorRef.current?.focus());
  }
  function cancel(): void {
    clearError('description');
    setEditing(false);
  }
  async function commit(): Promise<void> {
    if (value === description) {
      setEditing(false);
      return;
    }
    if (await save('description', value.trim() ? value : null))
      setEditing(false);
  }

  if (editing)
    return (
      <div className='flex flex-col gap-2'>
        <DescriptionEditor
          ref={editorRef}
          id={editorId}
          label={t('approvals.detail.editDescription')}
          value={value}
          onChange={setValue}
          files={approval.files}
          invalid={Boolean(errors.description)}
          disabled={saving === 'description'}
          onSubmit={() => void commit()}
          onEscape={cancel}
        />
        {errors.description ? (
          <p role='alert' className='text-sm text-destructive'>
            {errors.description}
          </p>
        ) : null}
        <div className='flex justify-end gap-2'>
          <Button
            variant='outline'
            size='sm'
            disabled={saving === 'description'}
            onClick={cancel}
          >
            {t('actions.cancel')}
          </Button>
          <Button
            size='sm'
            disabled={saving === 'description'}
            onClick={() => void commit()}
          >
            {saving === 'description' ? (
              <Spinner data-icon='inline-start' />
            ) : null}
            {t('actions.save')}
          </Button>
        </div>
      </div>
    );
  return (
    // A double-click edits it (not on a link or a file), and so does the pencil shown at its top right under the
    // pointer: over the text, on the hover shade, taking no width from it.
    <div
      className={
        editable
          ? 'group/description relative -mx-2 cursor-text rounded-md px-2 py-1 transition-colors hover:bg-hover'
          : undefined
      }
      onDoubleClick={
        editable
          ? (event) => {
              if ((event.target as Element).closest('a, button')) return;
              window.getSelection()?.removeAllRanges();
              open();
            }
          : undefined
      }
    >
      {editable ? (
        <Button
          variant='ghost'
          size='icon-xs'
          aria-label={t('approvals.detail.editDescription')}
          title={t('approvals.detail.editDescription')}
          className='absolute top-1 right-1 bg-hover text-muted-foreground opacity-0 transition-opacity group-hover/description:opacity-100 focus-visible:opacity-100'
          onClick={open}
        >
          <PencilIcon />
        </Button>
      ) : null}
      {description.trim() ? (
        <LongText lines={5}>
          <EntryMarkdown files={approval.files}>{description}</EntryMarkdown>
        </LongText>
      ) : (
        <p className='text-sm text-muted-foreground'>
          {editable
            ? t('approvals.detail.noDescriptionEditable')
            : t('approvals.detail.noDescription')}
        </p>
      )}
    </div>
  );
}
