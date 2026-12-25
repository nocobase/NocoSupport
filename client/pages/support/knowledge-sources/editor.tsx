import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type FormEvent,
  type ReactElement,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useOutletContext, useParams } from 'react-router';

import { FeedbackForm } from '#components/feedback-form';
import { RouteDrawer } from '#components/route-drawer';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { useSettingsLeave } from '../../settings/hooks.js';
import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { useKnowledgeSourcesChanged } from '../live.js';
import { FormSkeleton } from '../skeletons.js';
import { SELECT_CONTENT } from '../tickets/filter-select.js';
import type { Frequency, Kind, Source } from './types.js';
import { FormFailure } from '../form-failure.js';
import { RequiredMark } from '../required-mark.js';

interface Draft {
  readonly title: string;
  readonly url: string;
  readonly kind: Kind;
  readonly pathPrefix: string;
  readonly excludePaths: string;
  readonly frequency: Frequency;
  readonly enabled: boolean;
}

/** When a source syncs, as the form offers it. */
const SCHEDULES = ['daily', 'weekly', 'manual'] as const;

const EMPTY: Draft = {
  title: '',
  url: '',
  kind: 'sitemap',
  pathPrefix: '',
  excludePaths: '',
  frequency: 'daily',
  enabled: true,
};

/** Folders as the form shows them: on one line, apart by commas; the server keeps them one per line. */
function listed(paths: string | null): string {
  return (paths ?? '').split('\n').filter(Boolean).join(', ');
}

function draftOf(source: Source): Draft {
  return {
    title: source.title,
    url: source.url,
    kind: source.kind,
    pathPrefix: listed(source.pathPrefix),
    excludePaths: listed(source.excludePaths),
    frequency: source.frequency,
    enabled: source.enabled,
  };
}

/**
 * Routes `/knowledge-sources/new` and `/knowledge-sources/:sourceId/edit`: a source, added or edited in a drawer over
 * the list, as the other records are. The drawer opens at once and stays while the list loads; the form puts its actions
 * in the drawer's footer and guards leaving with unsaved changes.
 */
export default function KnowledgeSourceEditor(): ReactElement {
  const { sourceId } = useParams();
  const { t } = useTranslation();
  // Kept while it reloads, and read again as a sync moves on, so the form unlocks once the sync is done.
  const request = useListData<{ data: Source[] }>('knowledgeSources', true);
  useKnowledgeSourcesChanged(request.reload);
  const row = request.data?.data.find((source) => source.id === sourceId);
  const [footer, setFooter] = useState<HTMLElement | null>(null);
  const guardRef = useRef<() => boolean | Promise<boolean>>(() => true);
  const missing = Boolean(sourceId && !request.loading && !row);
  return (
    <RouteDrawer
      title={t(sourceId ? 'knowledgeSources.edit' : 'knowledgeSources.add')}
      description={t('knowledgeSources.limits')}
      className='sm:max-w-xl'
      beforeClose={() => guardRef.current()}
      footer={<div ref={setFooter} className='contents' />}
    >
      {request.error || missing ? (
        <LoadError
          error={request.error}
          notFound={missing}
          onRetry={request.reload}
        />
      ) : !request.data ? (
        <FormSkeleton />
      ) : (
        <SourceForm
          key={sourceId ?? 'new'}
          existing={row ?? null}
          syncing={row?.status === 'syncing'}
          footer={footer}
          guardRef={guardRef}
        />
      )}
    </RouteDrawer>
  );
}

function SourceForm({
  existing,
  syncing,
  footer,
  guardRef,
}: {
  readonly existing: Source | null;
  /** A source being synced cannot be changed (the server refuses it): the form shows it, locked, until it is done. */
  readonly syncing: boolean;
  readonly footer: HTMLElement | null;
  readonly guardRef: { current: () => boolean | Promise<boolean> };
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const navigate = useNavigate();
  const parent = useOutletContext<{ reload(): void }>();
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [initial] = useState<Draft>(() =>
    existing ? draftOf(existing) : EMPTY,
  );
  const [draft, setDraft] = useState<Draft>(initial);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<{
    title?: string;
    url?: string;
    root?: string;
  }>({});
  const leave = useSettingsLeave(
    JSON.stringify(initial) !== JSON.stringify(draft),
    pending,
  );
  useEffect(() => {
    guardRef.current = leave.guard;
  });

  const set = (values: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...values }));
    // What is being corrected no longer says it is wrong.
    if ('title' in values)
      setErrors((current) => ({ ...current, title: undefined }));
    if ('url' in values)
      setErrors((current) => ({ ...current, url: undefined }));
  };

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (pending || syncing) return;
    const empty = {
      title: draft.title.trim() ? undefined : t('formFeedback.required'),
      url: draft.url.trim() ? undefined : t('formFeedback.required'),
    };
    if (empty.title || empty.url) {
      setErrors(empty);
      return;
    }
    setPending(true);
    setErrors({});
    try {
      await api.request({
        path: existing
          ? `knowledgeSources/${encodeURIComponent(existing.id)}`
          : 'knowledgeSources',
        method: existing ? 'PUT' : 'POST',
        json: {
          ...draft,
          pathPrefix: draft.kind === 'sitemap' ? draft.pathPrefix : null,
          excludePaths: draft.kind === 'sitemap' ? draft.excludePaths : null,
        },
      });
      toaster.show({
        type: 'success',
        title: t(
          existing ? 'knowledgeSources.saved' : 'knowledgeSources.added',
          { title: draft.title.trim() },
        ),
      });
      parent.reload();
      // Saved: the drawer closes without asking to discard it.
      leave.allow();
      void navigate(existing ? '../..' : '..', { relative: 'path' });
    } catch (failure: unknown) {
      const code = statusOf(failure);
      setErrors(
        code === 400
          ? { url: t('knowledgeSources.invalidUrl') }
          : {
              root:
                code === 403
                  ? t('support.saveError.forbidden')
                  : code === 409
                    ? t('knowledgeSources.busy')
                    : t('supportEdit.saveFailed'),
            },
      );
    } finally {
      setPending(false);
    }
  }

  return (
    // Its own question asks before leaving with changes (`useSettingsLeave`); the values say what those are.
    <FeedbackForm
      id='knowledge-source-form'
      // Checked here, so an empty or a wrong field says so in the form's own words, under itself.
      noValidate
      submitting={pending}
      values={() => draft}
      savedValues={initial}
      onSubmit={(event) => submit(event)}
    >
      {footer
        ? createPortal(
            <>
              <Button
                type='button'
                variant='outline'
                disabled={pending}
                onClick={() =>
                  void navigate(existing ? '../..' : '..', { relative: 'path' })
                }
              >
                {t('actions.cancel')}
              </Button>
              <Button
                type='submit'
                form='knowledge-source-form'
                disabled={pending || syncing}
              >
                {pending ? <Spinner data-icon='inline-start' /> : null}
                {t('knowledgeSources.save')}
              </Button>
            </>,
            footer,
          )
        : null}
      {syncing ? (
        <p
          role='status'
          className='bg-primary/8 text-primary mb-6 flex items-center gap-2 rounded-md px-3 py-2 text-sm'
        >
          <Spinner />
          {t('knowledgeSources.lockedWhileSyncing')}
        </p>
      ) : null}
      <fieldset disabled={syncing} className='contents'>
        <FieldGroup>
          {errors.root ? <FormFailure message={errors.root} /> : null}
          <Field data-invalid={errors.title ? true : undefined}>
            <FieldLabel htmlFor='source-title'>
              {t('knowledgeSources.fields.title')}
              <RequiredMark />
            </FieldLabel>
            <Input
              id='source-title'
              name='title'
              aria-required='true'
              aria-invalid={errors.title ? true : undefined}
              value={draft.title}
              maxLength={255}
              onChange={(event) => set({ title: event.target.value })}
            />
            {errors.title ? <FieldError>{errors.title}</FieldError> : null}
          </Field>
          <Field>
            <FieldLabel htmlFor='source-kind'>
              {t('knowledgeSources.fields.kind')}
            </FieldLabel>
            <Select
              items={[
                {
                  value: 'sitemap',
                  label: t('knowledgeSources.kind.sitemap'),
                },
                { value: 'page', label: t('knowledgeSources.kind.page') },
              ]}
              value={draft.kind}
              disabled={syncing}
              onValueChange={(next: string | null) =>
                set({ kind: next === 'page' ? 'page' : 'sitemap' })
              }
            >
              <SelectTrigger id='source-kind' className='w-full'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={SELECT_CONTENT}>
                <SelectItem value='sitemap'>
                  {t('knowledgeSources.kind.sitemap')}
                </SelectItem>
                <SelectItem value='page'>
                  {t('knowledgeSources.kind.page')}
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field data-invalid={errors.url ? true : undefined}>
            <FieldLabel htmlFor='source-url'>
              {t('knowledgeSources.fields.url')}
              <RequiredMark />
            </FieldLabel>
            <Input
              id='source-url'
              name='url'
              aria-required='true'
              aria-invalid={errors.url ? true : undefined}
              type='url'
              value={draft.url}
              maxLength={2048}
              placeholder={
                draft.kind === 'sitemap'
                  ? 'https://docs.example.com'
                  : 'https://docs.example.com/guide/install'
              }
              onChange={(event) => set({ url: event.target.value })}
            />
            <FieldDescription>
              {t(`knowledgeSources.urlHint.${draft.kind}`)}
            </FieldDescription>
            {errors.url ? <FieldError>{errors.url}</FieldError> : null}
          </Field>
          {draft.kind === 'sitemap' ? (
            <Field>
              <FieldLabel htmlFor='source-prefix'>
                {t('knowledgeSources.fields.pathPrefix')}
              </FieldLabel>
              <Input
                id='source-prefix'
                value={draft.pathPrefix}
                maxLength={512}
                placeholder='/core/, /studio/'
                onChange={(event) => set({ pathPrefix: event.target.value })}
              />
              <FieldDescription>
                {t('knowledgeSources.pathPrefixHint')}
              </FieldDescription>
            </Field>
          ) : null}
          {draft.kind === 'sitemap' ? (
            <Field>
              <FieldLabel htmlFor='source-exclude'>
                {t('knowledgeSources.fields.excludePaths')}
              </FieldLabel>
              <Input
                id='source-exclude'
                value={draft.excludePaths}
                maxLength={1024}
                placeholder='/zh-CN/, /ja-JP/'
                onChange={(event) => set({ excludePaths: event.target.value })}
              />
              <FieldDescription>
                {t('knowledgeSources.excludePathsHint')}
              </FieldDescription>
            </Field>
          ) : null}
          {/* One choice for when it syncs: a frequency, or only when someone asks (the source turned off). The frequency
              stays as it was while it syncs only by hand, for when it is put on a schedule again. */}
          <Field>
            <FieldLabel htmlFor='source-frequency'>
              {t('knowledgeSources.fields.frequency')}
            </FieldLabel>
            <Select
              items={SCHEDULES.map((value) => ({
                value,
                label: t(`knowledgeSources.frequency.${value}`),
              }))}
              value={draft.enabled ? draft.frequency : 'manual'}
              disabled={syncing}
              onValueChange={(next: string | null) =>
                set(
                  next === 'daily' || next === 'weekly'
                    ? { enabled: true, frequency: next }
                    : { enabled: false },
                )
              }
            >
              <SelectTrigger id='source-frequency' className='w-full'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={SELECT_CONTENT}>
                {SCHEDULES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`knowledgeSources.frequency.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldDescription>
              {t('knowledgeSources.frequencyHint')}
            </FieldDescription>
          </Field>
        </FieldGroup>
      </fieldset>
      {leave.dialog}
    </FeedbackForm>
  );
}
