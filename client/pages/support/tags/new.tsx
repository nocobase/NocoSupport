import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { CheckIcon } from 'lucide-react';
import { type ReactElement, useRef, useState } from 'react';
import { useOutletContext } from 'react-router';

import { RouteDialog } from '#components/route-dialog';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '#components/ui/input-group';
import { Spinner } from '#components/ui/spinner';
import { Textarea } from '#components/ui/textarea';
import { useRouteOverlay } from '#components/use-route-overlay';
import { cn } from 'cn';

import { TagBadge, TagDot } from '../badges.js';
import { reasonOf, statusOf, violatedFields } from '../errors.js';
import { RequiredMark } from '../required-mark.js';
import {
  nameLimit,
  nameMaxLength,
  nameWidth,
  TAG_NAME_MAX,
} from '../name-width.js';
import { DiscardDialog } from '../tickets/discard-dialog.js';
import { useDiscardGuard } from '../tickets/use-discard-guard.js';
import {
  isPresetTagColor,
  TAG_COLORS,
  type Tag,
  type TagColor,
} from '../tickets/types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { presetHex, useTagColorLabel } from './color-label.js';
import type { TagsOutletContext } from './outlet-context.js';

const FORM_ID = 'tag-new-form';
const HEX = /^#[0-9a-f]{6}$/iu;

interface NewTagInput {
  readonly name: string;
  readonly color: TagColor;
  readonly description: string | null;
  readonly sort: number;
}

/**
 * Route `/settings/tags/new`: a new tag in a dialog over the list. Its name, its colour from the palette laid out in
 * the form (or a code of one's own) and a description, with a preview of the tag as tickets show it. It goes last in
 * the list's order; everything is edited in place in the list afterwards.
 */
export default function NewTagPage(): ReactElement {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  return (
    <RouteDialog
      title={t('tags.newTitle')}
      className='sm:max-w-md'
      beforeClose={guard.beforeClose}
      footer={<Footer submitting={submitting} />}
    >
      <NewTagForm
        onSubmittingChange={(value) => {
          submittingRef.current = value;
          setSubmitting(value);
        }}
        onDirtyChange={(dirty) => {
          dirtyRef.current = dirty;
        }}
      />
      <DiscardDialog
        {...guard.dialog}
        title={t('supportEdit.discardTitle')}
        description={t('supportEdit.discardDescription')}
      />
    </RouteDialog>
  );
}

function Footer({
  submitting,
}: {
  readonly submitting: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const { close } = useRouteOverlay();
  return (
    <>
      <Button
        type='button'
        variant='outline'
        disabled={submitting}
        onClick={() => void close()}
      >
        {t('actions.cancel')}
      </Button>
      <Button type='submit' form={FORM_ID} disabled={submitting}>
        {submitting ? <Spinner data-icon='inline-start' /> : null}
        {submitting ? t('actions.saving') : t('actions.create')}
      </Button>
    </>
  );
}

function NewTagForm({
  onSubmittingChange,
  onDirtyChange,
}: {
  readonly onSubmittingChange: (submitting: boolean) => void;
  readonly onDirtyChange: (dirty: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { close } = useRouteOverlay();
  const { session } = useAuthentication();
  const { reload, nextSort } = useOutletContext<TagsOutletContext>();
  const outcome = usePendingOutcome<NewTagInput>(
    `${session?.user.id}:support:${FORM_ID}`,
  );
  const colorLabel = useTagColorLabel();
  const [name, setName] = useState('');
  const [color, setColor] = useState<TagColor>('gray');
  // The code field always shows the chosen colour's code: a preset's as the theme paints it, or one's own.
  const [custom, setCustom] = useState(() => presetHex('gray') ?? '');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<{ name?: string; root?: string }>({});
  const nameRef = useRef<HTMLInputElement>(null);
  onDirtyChange(name.trim() !== '' || description.trim() !== '');

  async function submit(again?: NewTagInput): Promise<void> {
    if (!again) {
      const trimmed = name.trim();
      const message = !trimmed
        ? t('tags.form.nameRequired')
        : nameWidth(trimmed) > TAG_NAME_MAX
          ? t('support.nameTooLong', nameLimit(TAG_NAME_MAX))
          : undefined;
      if (message) {
        setErrors({ name: message });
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
    setErrors({});
    onSubmittingChange(true);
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
      onDirtyChange(false);
      onSubmittingChange(false);
      reload();
      void close();
    } catch (failure: unknown) {
      if (reasonOf(failure) === 'TAG_NAME_TAKEN') {
        setErrors({ name: t('tags.form.nameTaken') });
        nameRef.current?.focus();
      } else if (violatedFields(failure).includes('name')) {
        setErrors({ name: t('tags.form.nameRequired') });
        nameRef.current?.focus();
      } else
        setErrors({
          root:
            statusOf(failure) === 403
              ? t('support.saveError.forbidden')
              : t('supportEdit.saveFailed'),
        });
    } finally {
      onSubmittingChange(false);
    }
  }

  const customValid = HEX.test(custom.trim());
  return (
    <form
      id={FORM_ID}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void submit(input)}
        check={async () => {
          reload();
          return 'unclear';
        }}
        onReleased={(result) => {
          if (result === 'committed') void close();
        }}
      />
      <FieldGroup>
        <Field data-invalid={Boolean(errors.name)}>
          <FieldLabel htmlFor={`${FORM_ID}-name`}>
            {t('tags.fields.name')}
            <RequiredMark />
          </FieldLabel>
          {/* How much of the ten characters is used, at the input's end. */}
          <InputGroup>
            <InputGroupInput
              ref={nameRef}
              id={`${FORM_ID}-name`}
              autoFocus
              autoComplete='off'
              maxLength={nameMaxLength(TAG_NAME_MAX)}
              aria-required='true'
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={`${FORM_ID}-name-count`}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setErrors((current) => ({ ...current, name: undefined }));
              }}
            />
            <InputGroupAddon align='inline-end'>
              {/* Counted in the reader's own unit (`nameLimit`); red past the limit. */}
              <InputGroupText
                id={`${FORM_ID}-name-count`}
                className={cn(
                  'tabular-nums',
                  nameWidth(name) > TAG_NAME_MAX && 'text-destructive',
                )}
                aria-label={t(
                  'tags.form.nameCount',
                  nameLimit(TAG_NAME_MAX, name),
                )}
              >
                {t('tags.form.nameCounter', nameLimit(TAG_NAME_MAX, name))}
              </InputGroupText>
            </InputGroupAddon>
          </InputGroup>
          <FieldError
            errors={[errors.name ? { message: errors.name } : undefined]}
          />
        </Field>

        <FieldSet>
          <FieldLegend variant='label'>{t('tags.fields.color')}</FieldLegend>
          {/* The palette laid out in the form, the chosen colour ringed; a code of one's own below it. */}
          <div
            role='radiogroup'
            aria-label={t('tags.fields.color')}
            className='flex flex-wrap gap-2'
          >
            {TAG_COLORS.map((option) => (
              <button
                key={option}
                type='button'
                role='radio'
                aria-checked={color === option}
                aria-label={colorLabel(option)}
                title={colorLabel(option)}
                className={cn(
                  'flex size-7 items-center justify-center rounded-md border transition-shadow outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  color === option &&
                    'ring-2 ring-primary ring-offset-1 ring-offset-background',
                )}
                onClick={() => {
                  setColor(option);
                  setCustom(presetHex(option) ?? '');
                }}
              >
                <TagDot color={option} className='size-4 rounded-[3px]' />
              </button>
            ))}
          </div>
          <div className='flex items-center gap-2'>
            <input
              type='color'
              aria-label={t('tags.customColor.picker')}
              className='size-7 shrink-0 cursor-pointer rounded-md border bg-transparent p-0.5'
              value={customValid ? custom.trim().toLowerCase() : '#888888'}
              onChange={(event) => {
                setCustom(event.target.value);
                setColor(event.target.value.toLowerCase() as TagColor);
              }}
            />
            <Input
              aria-label={t('tags.customColor.code')}
              placeholder='#3B82F6'
              className='w-32 font-mono text-xs'
              value={custom}
              onChange={(event) => {
                const next = event.target.value;
                setCustom(next);
                if (HEX.test(next.trim()))
                  setColor(next.trim().toLowerCase() as TagColor);
              }}
            />
            {!isPresetTagColor(color) ? (
              <CheckIcon aria-hidden='true' className='size-4 text-primary' />
            ) : null}
          </div>
        </FieldSet>

        <Field>
          <FieldLabel htmlFor={`${FORM_ID}-description`}>
            {t('tags.fields.description')}
          </FieldLabel>
          <Textarea
            id={`${FORM_ID}-description`}
            rows={2}
            maxLength={255}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>

        {/* What tickets will show. */}
        <div className='flex items-center gap-2 text-sm text-muted-foreground'>
          {t('tags.preview')}
          <TagBadge
            tag={{ name: name.trim() || t('tags.fields.name'), color }}
          />
        </div>

        {errors.root ? (
          <p role='alert' className='text-sm text-destructive'>
            {errors.root}
          </p>
        ) : null}
      </FieldGroup>
    </form>
  );
}
