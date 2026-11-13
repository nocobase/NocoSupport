import { useTranslation } from '@nocobase/i18n/client';
import { PencilIcon } from 'lucide-react';
import { type ReactElement, type Ref, useId, useRef, useState } from 'react';

import { LongText } from '#components/long-text';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';

import {
  DescriptionEditor,
  type DescriptionEditorHandle,
} from '../../attachments/description-editor.js';
import { EntryFiles } from '../../attachments/entry-files.js';
import { EntryMarkdown } from '../../attachments/entry-markdown.js';
import { filesOutsideText } from '../../attachments/inline-files.js';
import { InlineTitlePencil, InlineTitleText } from '../../inline-title.js';
import {
  nameLimit,
  REQUEST_TEXT_MAX,
  TICKET_TITLE_MAX,
} from '../../name-width.js';
import { useInlineSave } from '../../use-inline-save.js';
import type { TaskDetail } from '../types.js';

// A task's title and description edited where they are shown, as its properties are: a double-click (or the pencil)
// opens the editor in place, Enter or ⌘/Ctrl Enter saves, Escape puts it back. One PATCH with the version read
// (`useInlineSave`). The title's editor is shared with a ticket's (`inline-title.tsx`).

function useTaskSave(
  task: TaskDetail,
  onSaved: (task: TaskDetail) => void,
  onNotFound: () => void,
) {
  const { t } = useTranslation();
  return useInlineSave<TaskDetail>({
    path: `tasks/${encodeURIComponent(task.id)}`,
    record: task,
    onSaved,
    onNotFound,
    // An empty title never reaches the server (`InlineTitleText` says so itself), so what it refuses is too long: held
    // as a ticket's subject and description are.
    fieldMessage: (field) =>
      field === 'title'
        ? t('support.nameTooLong', nameLimit(TICKET_TITLE_MAX))
        : t('support.nameTooLong', nameLimit(REQUEST_TEXT_MAX)),
  });
}

/**
 * The title in the page's heading: its text, or, while `editing`, an input in the heading's own type. `ref` is the
 * focusable text the page moves focus to.
 */
export function TaskTitleText({
  task,
  editable,
  editing,
  onEditingChange,
  onSaved,
  onNotFound,
  ref,
}: {
  readonly task: TaskDetail;
  readonly editable: boolean;
  readonly editing: boolean;
  readonly onEditingChange: (editing: boolean) => void;
  readonly onSaved: (task: TaskDetail) => void;
  readonly onNotFound: () => void;
  readonly ref?: Ref<HTMLSpanElement>;
}): ReactElement {
  const { t } = useTranslation();
  const { saving, errors, save, clearError } = useTaskSave(
    task,
    onSaved,
    onNotFound,
  );
  return (
    <InlineTitleText
      ref={ref}
      title={task.title}
      label={t('tasks.fields.title')}
      requiredMessage={t('tasks.detail.titleRequired')}
      editable={editable}
      editing={editing}
      onEditingChange={onEditingChange}
      save={(title) => save('title', title)}
      saving={saving === 'title'}
      error={errors.title}
      clearError={() => clearError('title')}
    />
  );
}

/** The pencil after the title, shown while the pointer is over the header. */
export function TaskTitlePencil({
  onEdit,
}: {
  readonly onEdit: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <InlineTitlePencil label={t('tasks.detail.editTitle')} onEdit={onEdit} />
  );
}

/**
 * The description: its text, double-clicked (or Edit) to open the rich text editor in place, with Save and Cancel under
 * it. The files it was written with stay where they are; new ones are added from the Edit dialog.
 */
export function TaskDescription({
  task,
  editable,
  onSaved,
  onNotFound,
}: {
  readonly task: TaskDetail;
  readonly editable: boolean;
  readonly onSaved: (task: TaskDetail) => void;
  readonly onNotFound: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const { saving, errors, save, clearError } = useTaskSave(
    task,
    onSaved,
    onNotFound,
  );
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const editorRef = useRef<DescriptionEditorHandle>(null);
  const editorId = useId();
  const description = task.description ?? '';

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

  return (
    <section
      aria-label={t('tasks.cards.description')}
      className='flex flex-col gap-2'
    >
      <h2 className='text-sm font-semibold'>{t('tasks.cards.description')}</h2>
      {editing ? (
        <div className='flex flex-col gap-2'>
          <DescriptionEditor
            ref={editorRef}
            id={editorId}
            label={t('tasks.detail.editDescription')}
            value={value}
            onChange={setValue}
            files={task.descriptionFiles}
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
      ) : (
        // A double-click edits it, as a property's does (not on a link or a file), and so does the pencil shown at its
        // top right under the pointer: over the text, on the hover shade, taking no width from it.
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
              aria-label={t('tasks.detail.editDescription')}
              title={t('tasks.detail.editDescription')}
              className='absolute top-1 right-1 bg-hover text-muted-foreground opacity-0 transition-opacity group-hover/description:opacity-100 focus-visible:opacity-100'
              onClick={open}
            >
              <PencilIcon />
            </Button>
          ) : null}
          {description.trim() ? (
            <>
              <LongText lines={5}>
                <EntryMarkdown files={task.descriptionFiles}>
                  {description}
                </EntryMarkdown>
              </LongText>
              <EntryFiles
                files={filesOutsideText(task.descriptionFiles, description)}
              />
            </>
          ) : (
            <p className='text-sm text-muted-foreground'>
              {editable
                ? t('tasks.detail.noDescription')
                : t('tasks.detail.noDescriptionReadOnly')}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
