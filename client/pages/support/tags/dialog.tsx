import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { useOutletContext, useParams } from 'react-router';

import { RouteDialog } from '#components/route-dialog';
import { Alert, AlertAction, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { RadioGroup, RadioGroupItem } from '#components/ui/radio-group';
import { Spinner } from '#components/ui/spinner';
import { Textarea } from '#components/ui/textarea';
import { useRouteOverlay } from '#components/use-route-overlay';
import { useListData } from '#hooks/use-list-data';

import { TagDot } from '../badges.js';
import {
  changedRecord,
  reasonOf,
  statusOf,
  violatedFields,
} from '../errors.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { FormSkeleton } from '../skeletons.js';
import { DiscardDialog } from '../tickets/discard-dialog.js';
import { useDiscardGuard } from '../tickets/use-discard-guard.js';
import { TAG_COLORS, type Tag, type TagColor } from '../tickets/types.js';
import type { ListOutletContext } from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { usePendingOutcome } from '../use-pending-outcome.js';

const FORM_ID = 'tag-form';

interface NewTagInput {
  readonly name: string;
  readonly color: TagColor;
  readonly description: string | null;
  readonly sort: number;
}
type State = 'loading' | 'ready' | 'gone' | 'failed';

/**
 * Routes `new` and `:tagId/edit` under the tag list (design §3.7): a tag's name, colour, description and order. The
 * edit form starts from the tag as the server has it now (T3.8).
 */
export default function TagDialogPage(): ReactElement {
  const { t } = useTranslation();
  const { tagId } = useParams();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const savedRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  const [state, setState] = useState<State>(tagId ? 'loading' : 'ready');
  return (
    <RouteDialog
      title={tagId ? t('tags.editTitle') : t('tags.newTitle')}
      className='sm:max-w-md'
      beforeClose={guard.beforeClose}
      footer={
        <Footer creating={!tagId} state={state} submitting={submitting} />
      }
    >
      <TagForm
        key={tagId ?? 'new'}
        tagId={tagId}
        onState={setState}
        onSubmittingChange={(value) => {
          submittingRef.current = value;
          setSubmitting(value);
        }}
        onDirtyChange={(dirty) => {
          dirtyRef.current = dirty && !savedRef.current;
        }}
        onDone={() => {
          savedRef.current = true;
          dirtyRef.current = false;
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
  creating,
  state,
  submitting,
}: {
  readonly creating: boolean;
  readonly state: State;
  readonly submitting: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const { close, isClosing } = useRouteOverlay();
  if (state === 'gone')
    return (
      <Button
        type='button'
        variant='outline'
        disabled={isClosing}
        onClick={() => void close()}
      >
        {t('actions.close')}
      </Button>
    );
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
      <Button
        type='submit'
        form={FORM_ID}
        disabled={state !== 'ready' || submitting}
      >
        {submitting ? <Spinner data-icon='inline-start' /> : null}
        {submitting
          ? t('actions.saving')
          : creating
            ? t('actions.create')
            : t('actions.save')}
      </Button>
    </>
  );
}

interface Values {
  readonly name: string;
  readonly color: TagColor;
  readonly description: string;
  readonly sort: string;
}

const EMPTY: Values = { name: '', color: 'gray', description: '', sort: '0' };

function valuesOf(tag: Tag): Values {
  return {
    name: tag.name,
    color: tag.color,
    description: tag.description ?? '',
    sort: String(tag.sort),
  };
}

function TagForm({
  tagId,
  onState,
  onSubmittingChange,
  onDirtyChange,
  onDone,
}: {
  readonly tagId: string | undefined;
  readonly onState: (state: State) => void;
  readonly onSubmittingChange: (submitting: boolean) => void;
  readonly onDirtyChange: (dirty: boolean) => void;
  /** Saved: nothing is unsaved any more, even while the dialog re-renders on its way out. */
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { close } = useRouteOverlay();
  const { session } = useAuthentication();
  const { reload } = useOutletContext<ListOutletContext>();
  const outcome = usePendingOutcome<NewTagInput>(
    `${session?.user.id}:support:${FORM_ID}`,
  );
  // The dictionary answers whole; the tag being edited is read from it as it is now (there is no single-tag read).
  const request = useListData<{ data: Tag[] }>('tags', { active: !!tagId });
  const loaded = tagId
    ? request.data?.data.find((tag) => tag.id === tagId)
    : undefined;
  const [base, setBase] = useState<Tag>();
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<{
    name?: string;
    sort?: string;
    root?: string;
  }>({});
  const [changed, setChanged] = useState<Tag>();
  const [gone, setGone] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  // Filled once from the record as the server has it now (T3.8), during render rather than in an effect.
  if (loaded && !base) {
    setBase(loaded);
    setValues(valuesOf(loaded));
  }
  const missing =
    gone ||
    statusOf(request.error) === 404 ||
    (!!tagId && request.data !== undefined && !loaded && !base);
  useEffect(() => {
    if (missing) reload();
  }, [missing, reload]);
  useEffect(() => {
    onState(
      !tagId
        ? 'ready'
        : missing
          ? 'gone'
          : request.error && !base
            ? 'failed'
            : base
              ? 'ready'
              : 'loading',
    );
  }, [tagId, missing, request.error, base, onState]);
  const start = base ? valuesOf(base) : EMPTY;
  onDirtyChange(
    values.name !== start.name ||
      values.color !== start.color ||
      values.description !== start.description ||
      values.sort !== start.sort,
  );

  function set<K extends keyof Values>(key: K, value: Values[K]): void {
    setValues((current) => ({ ...current, [key]: value }));
    if (key === 'name' || key === 'sort')
      setErrors((current) => ({ ...current, [key]: undefined }));
  }

  /** `again` repeats a create whose result is unknown, exactly as it was sent (same operation key). */
  async function submit(again?: NewTagInput): Promise<void> {
    const next: typeof errors = {};
    if (again) setErrors({});
    else {
      if (!values.name.trim()) next.name = t('tags.form.nameRequired');
      else if (values.name.trim().length > 64)
        next.name = t('support.tooLong', { max: 64 });
      if (!/^-?\d+$/u.test(values.sort.trim()))
        next.sort = t('tags.form.sortInvalid');
      setErrors(next);
      if (next.name || next.sort) {
        if (next.name) nameRef.current?.focus();
        else document.getElementById(`${FORM_ID}-sort`)?.focus();
        return;
      }
    }
    const json: NewTagInput = again ?? {
      name: values.name.trim(),
      color: values.color,
      description: values.description.trim() || null,
      sort: Number(values.sort.trim()),
    };
    onSubmittingChange(true);
    try {
      let saved: Tag;
      if (base) {
        const response = await api.request<{ data: Tag }>({
          path: `tags/${encodeURIComponent(base.id)}`,
          method: 'PATCH',
          json: { version: base.version, ...json },
        });
        saved = response.data;
      } else {
        const result = await outcome.run(json, (key) =>
          api.request<{ data: Tag }>({
            path: 'tags',
            method: 'POST',
            headers: { 'Idempotency-Key': key },
            json,
          }),
        );
        if (!result) return;
        saved = result.data;
      }
      toaster.show({
        type: 'success',
        title: base
          ? t('tags.saved', { name: saved.name })
          : t('tags.created', { name: saved.name }),
      });
      onSubmittingChange(false);
      onDone();
      reload();
      void close();
    } catch (error: unknown) {
      const latest = changedRecord<Tag>(error);
      const reason = reasonOf(error);
      if (latest) {
        setChanged(latest);
        reload();
      } else if (reason === 'TAG_NAME_TAKEN') {
        setErrors({ name: t('tags.form.nameTaken') });
        nameRef.current?.focus();
      } else if (statusOf(error) === 404) setGone(true);
      else if (violatedFields(error).includes('name')) {
        setErrors({ name: t('tags.form.nameRequired') });
        nameRef.current?.focus();
      } else
        setErrors({
          root:
            statusOf(error) === 403
              ? t('support.saveError.forbidden')
              : t('supportEdit.saveFailed'),
        });
    } finally {
      onSubmittingChange(false);
    }
  }

  if (tagId && (missing || (request.error && !base)))
    return (
      <LoadError
        error={missing ? undefined : request.error}
        notFound={missing}
        onRetry={request.reload}
      />
    );
  if (tagId && !base) return <FormSkeleton fields={4} />;
  return (
    <form
      id={FORM_ID}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <FieldGroup>
        <UnknownOutcome
          outcome={outcome}
          onResend={(input) => void submit(input)}
          check={async () => {
            reload();
            return 'unclear';
          }}
          onReleased={(result) => {
            // The person saw it in the list: the dialog's work is done.
            if (result === 'committed') {
              onDone();
              void close();
            }
          }}
        />
        {changed ? (
          <Alert variant='destructive'>
            <AlertDescription>{t('supportEdit.changed')}</AlertDescription>
            <AlertAction>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => {
                  setBase(changed);
                  setValues(valuesOf(changed));
                  setChanged(undefined);
                  setErrors({});
                }}
              >
                {t('supportEdit.loadLatest')}
              </Button>
            </AlertAction>
          </Alert>
        ) : errors.root &&
          !(outcome.unknown && errors.root === t('supportEdit.saveFailed')) ? (
          <Alert variant='destructive'>
            <AlertDescription>{errors.root}</AlertDescription>
          </Alert>
        ) : null}
        <Field data-invalid={errors.name ? true : undefined}>
          <FieldLabel htmlFor={`${FORM_ID}-name`}>
            {t('tags.fields.name')}
            <RequiredMark />
          </FieldLabel>
          <Input
            ref={nameRef}
            id={`${FORM_ID}-name`}
            value={values.name}
            autoComplete='off'
            aria-required='true'
            aria-invalid={errors.name ? true : undefined}
            onChange={(event) => set('name', event.target.value)}
          />
          {errors.name ? <FieldError>{errors.name}</FieldError> : null}
        </Field>
        <FieldSet>
          <FieldLegend variant='label'>{t('tags.fields.color')}</FieldLegend>
          <RadioGroup
            value={values.color}
            onValueChange={(value) => set('color', value as TagColor)}
            className='grid grid-cols-3 gap-3'
          >
            {TAG_COLORS.map((color) => (
              <Field key={color} orientation='horizontal'>
                <RadioGroupItem
                  value={color}
                  id={`${FORM_ID}-color-${color}`}
                />
                <FieldLabel
                  htmlFor={`${FORM_ID}-color-${color}`}
                  className='inline-flex items-center gap-1.5 font-normal'
                >
                  <TagDot color={color} />
                  {t(`tags.colors.${color}`)}
                </FieldLabel>
              </Field>
            ))}
          </RadioGroup>
        </FieldSet>
        <Field>
          <FieldLabel htmlFor={`${FORM_ID}-description`}>
            {t('tags.fields.description')}
          </FieldLabel>
          <Textarea
            id={`${FORM_ID}-description`}
            rows={2}
            maxLength={255}
            value={values.description}
            onChange={(event) => set('description', event.target.value)}
          />
        </Field>
        <Field data-invalid={errors.sort ? true : undefined}>
          <FieldLabel htmlFor={`${FORM_ID}-sort`}>
            {t('tags.fields.sort')}
          </FieldLabel>
          <Input
            id={`${FORM_ID}-sort`}
            inputMode='numeric'
            className='sm:w-32'
            value={values.sort}
            aria-invalid={errors.sort ? true : undefined}
            onChange={(event) => set('sort', event.target.value)}
          />
          <FieldDescription>{t('tags.fields.sortHint')}</FieldDescription>
          {errors.sort ? <FieldError>{errors.sort}</FieldError> : null}
        </Field>
      </FieldGroup>
    </form>
  );
}
