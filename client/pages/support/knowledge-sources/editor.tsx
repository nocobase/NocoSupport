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
import { Switch } from '#components/ui/switch';
import { useListData } from '#hooks/use-list-data';

import { useSettingsLeave } from '../../settings/hooks.js';
import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { useKnowledgeSourcesChanged } from '../live.js';
import { FormSkeleton } from '../skeletons.js';
import { SELECT_CONTENT } from '../tickets/filter-select.js';
import type { Frequency, Kind, Source } from './types.js';

interface Draft {
  readonly title: string;
  readonly url: string;
  readonly kind: Kind;
  readonly pathPrefix: string;
  readonly excludePaths: string;
  readonly frequency: Frequency;
  readonly enabled: boolean;
}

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
  const [initial] = useState<Draft>(() =>
    existing ? draftOf(existing) : EMPTY,
  );
  const [draft, setDraft] = useState<Draft>(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const leave = useSettingsLeave(
    JSON.stringify(initial) !== JSON.stringify(draft),
    pending,
  );
  useEffect(() => {
    guardRef.current = leave.guard;
  });

  const set = (values: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...values }));

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (pending || syncing) return;
    if (!draft.title.trim() || !draft.url.trim()) {
      setError(t('knowledgeSources.required'));
      return;
    }
    setPending(true);
    setError(undefined);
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
      leave.allow();
      void navigate(existing ? '../..' : '..', { relative: 'path' });
    } catch (failure: unknown) {
      const code = statusOf(failure);
      setError(
        code === 400
          ? t('knowledgeSources.invalidUrl')
          : code === 403
            ? t('support.saveError.forbidden')
            : code === 409
              ? t('knowledgeSources.busy')
              : t('supportEdit.saveFailed'),
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form id='knowledge-source-form' onSubmit={(event) => void submit(event)}>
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
          <Field>
            <FieldLabel htmlFor='source-title'>
              {t('knowledgeSources.fields.title')}
            </FieldLabel>
            <Input
              id='source-title'
              value={draft.title}
              maxLength={255}
              onChange={(event) => set({ title: event.target.value })}
            />
            <FieldDescription>
              {t('knowledgeSources.titleHint')}
            </FieldDescription>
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
          <Field>
            <FieldLabel htmlFor='source-url'>
              {t('knowledgeSources.fields.url')}
            </FieldLabel>
            <Input
              id='source-url'
              type='url'
              value={draft.url}
              maxLength={2048}
              placeholder={
                draft.kind === 'sitemap'
                  ? 'https://docs.example.com/'
                  : 'https://docs.example.com/guide/install'
              }
              onChange={(event) => set({ url: event.target.value })}
            />
            <FieldDescription>
              {t(`knowledgeSources.urlHint.${draft.kind}`)}
            </FieldDescription>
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
          <Field>
            <FieldLabel htmlFor='source-frequency'>
              {t('knowledgeSources.fields.frequency')}
            </FieldLabel>
            <Select
              items={[
                {
                  value: 'daily',
                  label: t('knowledgeSources.frequency.daily'),
                },
                {
                  value: 'weekly',
                  label: t('knowledgeSources.frequency.weekly'),
                },
              ]}
              value={draft.frequency}
              disabled={syncing}
              onValueChange={(next: string | null) =>
                set({ frequency: next === 'weekly' ? 'weekly' : 'daily' })
              }
            >
              <SelectTrigger id='source-frequency' className='w-full'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={SELECT_CONTENT}>
                <SelectItem value='daily'>
                  {t('knowledgeSources.frequency.daily')}
                </SelectItem>
                <SelectItem value='weekly'>
                  {t('knowledgeSources.frequency.weekly')}
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field orientation='horizontal'>
            <Switch
              id='source-enabled'
              checked={draft.enabled}
              disabled={syncing}
              onCheckedChange={(checked) => set({ enabled: checked })}
            />
            <FieldLabel htmlFor='source-enabled'>
              {t('knowledgeSources.fields.enabled')}
            </FieldLabel>
          </Field>
          {error ? <FieldError errors={[{ message: error }]} /> : null}
        </FieldGroup>
      </fieldset>
      {leave.dialog}
    </form>
  );
}
