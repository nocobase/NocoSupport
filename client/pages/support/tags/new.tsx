import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { CheckIcon } from 'lucide-react';
import { type ReactElement, useRef, useState } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router';

import { FeedbackForm } from '#components/feedback-form';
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
import { Spinner } from '#components/ui/spinner';
import { Textarea } from '#components/ui/textarea';
import { useRouteOverlay } from '#components/use-route-overlay';
import { cn } from 'cn';

import { TagBadge, TagDot } from '../badges.js';
import { reasonOf, statusOf, violatedFields } from '../errors.js';
import { RequiredMark } from '../required-mark.js';
import { NameInput, NameLabel } from '../name-input.js';
import { nameLimit, nameWidth, TAG_NAME_MAX } from '../name-width.js';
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
  return (
    // Leaving with anything entered asks first, by every way out: the dialog's own question, from the form's values.
    <RouteDialog
      title={t('tags.newTitle')}
      className='sm:max-w-md'
      footer={<Footer submitting={submitting} />}
    >
      <NewTagForm onSubmittingChange={setSubmitting} />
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

/** What a new tag starts from. */
const BLANK = { name: '', color: 'gray', description: '' };

function NewTagForm({
  onSubmittingChange,
}: {
  readonly onSubmittingChange: (submitting: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { close } = useRouteOverlay();
  const navigate = useNavigate();
  const location = useLocation();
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
  // Created: nothing is unsaved any more, whichever way the dialog then closes.
  const createdRef = useRef(false);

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
      createdRef.current = true;
      onSubmittingChange(false);
      reload();
      // The save's own way out: `close()` does nothing while the form's save runs, so the save leaves by navigating.
      await navigate(
        { pathname: '..', search: location.search },
        { replace: true },
      );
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
  // While the result is unknown, the explanation above the form says it instead of the generic failure.
  const rootError = outcome.unknown ? undefined : errors.root;
  return (
    <FeedbackForm
      id={FORM_ID}
      noValidate
      // Spaces the failure message above the fields from the first of them.
      className='flex flex-col gap-4'
      // What a new tag starts from, so leaving after typing asks first, and after the save's own close it does not.
      values={() =>
        createdRef.current
          ? BLANK
          : { name: name.trim(), color, description: description.trim() }
      }
      savedValues={BLANK}
      // A failure that is not about one field shows once above the form, which stays open with its input.
      error={rootError}
      errorContent={rootError}
      onSubmit={async () => {
        await submit();
      }}
    >
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void submit(input)}
        check={async (original) => {
          reload();
          if (!original) return 'unclear';
          const { data } = await api.request<{ data: Tag[] }>({ path: 'tags' });
          const { input } = original;
          // Names are unique, whatever their case: another of the name would have refused this one.
          const same = data.find(
            (tag) => tag.name.toLowerCase() === input.name.toLowerCase(),
          );
          if (!same) return 'notFound';
          return same.color === input.color &&
            (same.description ?? null) === input.description
            ? 'found'
            : 'unclear';
        }}
        onReleased={(result) => {
          if (result !== 'committed') return;
          createdRef.current = true;
          void close();
        }}
      />
      <FieldGroup>
        <Field data-invalid={Boolean(errors.name)}>
          <NameLabel
            htmlFor={`${FORM_ID}-name`}
            max={TAG_NAME_MAX}
            value={name}
          >
            {t('tags.fields.name')}
            <RequiredMark />
          </NameLabel>
          <NameInput
            ref={nameRef}
            id={`${FORM_ID}-name`}
            max={TAG_NAME_MAX}
            autoFocus
            autoComplete='off'
            aria-required='true'
            aria-invalid={errors.name ? true : undefined}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setErrors((current) => ({ ...current, name: undefined }));
            }}
          />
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
              <Button
                key={option}
                type='button'
                variant='ghost'
                size='icon-sm'
                role='radio'
                aria-checked={color === option}
                aria-label={colorLabel(option)}
                title={colorLabel(option)}
                className={cn(
                  'rounded-md border-border transition-shadow',
                  color === option &&
                    'ring-2 ring-primary ring-offset-1 ring-offset-background',
                )}
                onClick={() => {
                  setColor(option);
                  setCustom(presetHex(option) ?? '');
                }}
              >
                <TagDot color={option} className='size-4 rounded-xs' />
              </Button>
            ))}
          </div>
          <div className='flex items-center gap-2'>
            {/* ui-component-exception: The browser's own colour chooser; no installed primitive picks a colour, and the code beside it is an Input. */}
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
              className='w-32 font-mono text-base md:text-xs'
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
      </FieldGroup>
    </FeedbackForm>
  );
}
