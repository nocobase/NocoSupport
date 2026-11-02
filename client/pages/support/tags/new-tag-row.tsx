import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useRef, useState } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';

import { reasonOf, statusOf, violatedFields } from '../errors.js';
import type { Tag, TagColor } from '../tickets/types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { TagColorPicker } from './inline-cells.js';

const SCOPE = 'tag-new-row';

interface NewTagInput {
  readonly name: string;
  readonly color: TagColor;
  readonly description: string | null;
  readonly sort: number;
}

/**
 * A new tag, typed in a row above the list rather than in a dialog: its colour, name and description, created with
 * Enter or Create, Escape or Cancel leaving it. New tags go last (`sort` past the largest), and their order is changed
 * in the list like any other value.
 */
export function NewTagRow({
  nextSort,
  onCreated,
  onCancel,
}: {
  readonly nextSort: number;
  readonly onCreated: () => void;
  readonly onCancel: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { session } = useAuthentication();
  const outcome = usePendingOutcome<NewTagInput>(
    `${session?.user.id}:support:${SCOPE}`,
  );
  const [name, setName] = useState('');
  const [color, setColor] = useState<TagColor>('gray');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  async function submit(again?: NewTagInput): Promise<void> {
    if (!again) {
      const trimmed = name.trim();
      if (!trimmed) {
        setError(t('tags.form.nameRequired'));
        nameRef.current?.focus();
        return;
      }
      if (trimmed.length > 64) {
        setError(t('support.tooLong', { max: 64 }));
        nameRef.current?.focus();
        return;
      }
    }
    const json: NewTagInput = again ?? {
      name: name.trim(),
      color,
      description: description.trim() || null,
      sort: nextSort,
    };
    setSubmitting(true);
    try {
      const result = await outcome.run(json, (key) =>
        api.request<{ data: Tag }>({
          path: 'tags',
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          json,
        }),
      );
      if (!result) return;
      toaster.show({
        type: 'success',
        title: t('tags.created', { name: result.data.name }),
      });
      onCreated();
    } catch (failure: unknown) {
      if (reasonOf(failure) === 'TAG_NAME_TAKEN')
        setError(t('tags.form.nameTaken'));
      else if (violatedFields(failure).includes('name'))
        setError(t('tags.form.nameRequired'));
      else
        setError(
          statusOf(failure) === 403
            ? t('support.saveError.forbidden')
            : t('supportEdit.saveFailed'),
        );
      nameRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className='flex flex-col gap-2 rounded-lg border bg-card p-3'>
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void submit(input)}
        check={async () => {
          onCreated();
          return 'unclear';
        }}
        onReleased={(result) => {
          if (result === 'committed') onCreated();
        }}
      />
      <form
        noValidate
        className='flex flex-wrap items-start gap-2'
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !submitting) {
            event.preventDefault();
            onCancel();
          }
        }}
      >
        <div className='flex h-9 items-center'>
          <TagColorPicker
            color={color}
            label={t('tags.fields.color')}
            editable
            onChange={setColor}
          />
        </div>
        <div className='flex min-w-48 flex-1 flex-col gap-1'>
          <Input
            ref={nameRef}
            autoFocus
            aria-label={t('tags.fields.name')}
            aria-invalid={error ? true : undefined}
            placeholder={t('tags.fields.name')}
            value={name}
            disabled={submitting}
            onChange={(event) => {
              setName(event.target.value);
              setError(undefined);
            }}
          />
          {error ? (
            <p role='alert' className='text-xs text-destructive'>
              {error}
            </p>
          ) : null}
        </div>
        <Input
          className='min-w-48 flex-[2]'
          aria-label={t('tags.fields.description')}
          placeholder={t('tags.fields.description')}
          value={description}
          disabled={submitting}
          onChange={(event) => setDescription(event.target.value)}
        />
        <div className='flex gap-2'>
          <Button
            type='button'
            variant='outline'
            disabled={submitting}
            onClick={onCancel}
          >
            {t('actions.cancel')}
          </Button>
          <Button type='submit' disabled={submitting}>
            {submitting ? <Spinner data-icon='inline-start' /> : null}
            {t('actions.create')}
          </Button>
        </div>
      </form>
    </div>
  );
}
