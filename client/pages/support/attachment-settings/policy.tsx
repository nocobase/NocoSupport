import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type FormEvent,
  type ReactElement,
  useEffect,
  useRef,
  useState,
} from 'react';

import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '#components/ui/input-group';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { formatSize, useAttachmentLocale } from '../attachments/format.js';
import { invalidateUploadPolicy } from '../attachments/policy.js';
import {
  changedRecord,
  isUncertain,
  statusOf,
  violatedFields,
} from '../errors.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { FormSkeleton } from '../skeletons.js';
import { wholeNumber } from '../workflows/numbers.js';
import { useAttachmentSettings } from './context.js';

const PATH = 'supportSettings/uploads';
const FORM_ID = 'upload-policy-form';
const MAX_SIZE_MB = 100;
const MAX_FILES = 50;

interface UploadValues {
  readonly maxFileSizeMb: number;
  readonly maxFiles: number;
  readonly blockedExtensions: readonly string[];
}

interface UploadRecord {
  readonly key: 'uploads';
  readonly values: UploadValues;
  readonly version: number;
}

interface Draft {
  readonly maxFileSizeMb: string;
  readonly maxFiles: string;
  readonly blocked: string;
}

type Problem =
  'changed' | 'unknown' | 'notSaved' | 'session' | 'forbidden' | 'invalid';

interface Storage {
  readonly disk: string;
  readonly files: number;
  readonly bytes: number;
  readonly unattachedFiles: number;
  readonly unattachedBytes: number;
}

/** The extensions as typed: lower case, no dot, each once; commas, spaces and Chinese commas separate them. */
function extensionsOf(text: string): string[] {
  const seen = new Set<string>();
  for (const part of text.split(/[\s,，、;；]+/u)) {
    const value = part.trim().replace(/^\.+/u, '').toLowerCase();
    if (value) seen.add(value);
  }
  return [...seen];
}

function draftOf(values: UploadValues): Draft {
  return {
    maxFileSizeMb: String(values.maxFileSizeMb),
    maxFiles: String(values.maxFiles),
    blocked: values.blockedExtensions.join(', '),
  };
}

function sameValues(a: UploadValues, b: UploadValues): boolean {
  return (
    a.maxFileSizeMb === b.maxFileSizeMb &&
    a.maxFiles === b.maxFiles &&
    a.blockedExtensions.join(',') === b.blockedExtensions.join(',')
  );
}

/**
 * Tab Upload rules (attachments design §3.9): the upload policy in its own Card, saved whole with its version, and the
 * storage status, read only. Each Card loads and fails on its own.
 */
export default function UploadPolicyTab(): ReactElement {
  const { revision, reportLoading } = useAttachmentSettings();
  const policy = useListData<{ data: UploadRecord }>(PATH, {
    keepPreviousData: true,
  });
  const storage = useListData<{ data: Storage }>('attachments/storage', {
    keepPreviousData: true,
  });
  const reloadPolicy = policy.reload;
  const reloadStorage = storage.reload;
  // Refresh reads both Cards again; a policy being edited keeps its draft (the form adopts a new base only on load).
  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    reloadPolicy();
    reloadStorage();
  }, [revision, reloadPolicy, reloadStorage]);
  const loading = policy.loading || storage.loading;
  useEffect(() => {
    reportLoading(loading);
  }, [loading, reportLoading]);

  return (
    <div className='flex max-w-3xl flex-col gap-6'>
      <PolicyCard request={policy} />
      <StorageCard request={storage} />
    </div>
  );
}

function PolicyCard({
  request,
}: {
  readonly request: ReturnType<typeof useListData<{ data: UploadRecord }>>;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const update = useCan({
    resource: { type: 'settings', id: 'support.attachments' },
    action: 'update',
  });
  const [base, setBase] = useState<UploadRecord>();
  const [draft, setDraft] = useState<Draft>();
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>(
    {},
  );
  const [problem, setProblem] = useState<Problem>();
  const [latest, setLatest] = useState<UploadRecord>();
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const sizeRef = useRef<HTMLInputElement>(null);

  const loaded = request.data?.data;
  if (loaded && !base) {
    setBase(loaded);
    setDraft(draftOf(loaded.values));
  }
  const readOnly = !update.can || problem === 'forbidden';

  function validate(value: Draft): Partial<Record<keyof Draft, string>> {
    const found: Partial<Record<keyof Draft, string>> = {};
    const size = wholeNumber(value.maxFileSizeMb);
    if (size === null || size < 1 || size > MAX_SIZE_MB)
      found.maxFileSizeMb = t('attachmentSettings.policy.range', {
        max: MAX_SIZE_MB,
      });
    const count = wholeNumber(value.maxFiles);
    if (count === null || count < 1 || count > MAX_FILES)
      found.maxFiles = t('attachmentSettings.policy.range', { max: MAX_FILES });
    return found;
  }

  function change(next: Partial<Draft>): void {
    if (!draft) return;
    const updated = { ...draft, ...next };
    setDraft(updated);
    if (Object.keys(errors).length > 0) setErrors(validate(updated));
  }

  function valuesOf(value: Draft): UploadValues {
    return {
      maxFileSizeMb: wholeNumber(value.maxFileSizeMb) ?? 0,
      maxFiles: wholeNumber(value.maxFiles) ?? 0,
      blockedExtensions: extensionsOf(value.blocked),
    };
  }

  function saved(record: UploadRecord): void {
    setBase(record);
    setDraft(draftOf(record.values));
    setProblem(undefined);
    // This session's upload surfaces read the policy again; others rely on the server's checks (design I-14).
    invalidateUploadPolicy();
    toaster.show({
      type: 'success',
      title: t('attachmentSettings.policy.saved'),
    });
  }

  async function check(): Promise<void> {
    if (!draft) return;
    try {
      const { data } = await api.request<{ data: UploadRecord }>({
        path: PATH,
      });
      if (sameValues(data.values, valuesOf(draft))) {
        saved(data);
        return;
      }
      setBase(data);
      setProblem('notSaved');
    } catch {
      setProblem('unknown');
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!draft || !base || readOnly || saving) return;
    const found = validate(draft);
    setErrors(found);
    if (found.maxFileSizeMb || found.maxFiles) {
      document
        .getElementById(
          found.maxFileSizeMb ? `${FORM_ID}-size` : `${FORM_ID}-count`,
        )
        ?.focus();
      return;
    }
    setProblem(undefined);
    setSaving(true);
    try {
      const { data } = await api.request<{ data: UploadRecord }>({
        path: PATH,
        method: 'PUT',
        json: { version: base.version, values: valuesOf(draft) },
      });
      saved(data);
    } catch (failure: unknown) {
      const record = changedRecord<UploadRecord>(failure);
      const status = statusOf(failure);
      if (record) {
        setLatest(record);
        setProblem('changed');
      } else if (status === 400) {
        const fields = violatedFields(failure);
        const named: Partial<Record<keyof Draft, string>> = {
          ...(fields.some((field) => field.includes('maxFileSizeMb'))
            ? {
                maxFileSizeMb: t('attachmentSettings.policy.range', {
                  max: MAX_SIZE_MB,
                }),
              }
            : {}),
          ...(fields.some((field) => field.includes('maxFiles'))
            ? {
                maxFiles: t('attachmentSettings.policy.range', {
                  max: MAX_FILES,
                }),
              }
            : {}),
          ...(fields.some((field) => field.includes('blockedExtensions'))
            ? { blocked: t('attachmentSettings.policy.blockedInvalid') }
            : {}),
        };
        setErrors(named);
        // Nothing the form can point at: said above the fields (design §5).
        if (Object.keys(named).length === 0) setProblem('invalid');
      } else if (status === 401) setProblem('session');
      else if (status === 403) {
        setProblem('forbidden');
        requestAnimationFrame(() => titleRef.current?.focus());
      } else if (isUncertain(failure)) setProblem('unknown');
      else setProblem('invalid');
    } finally {
      setSaving(false);
    }
  }

  let content: ReactElement;
  if (request.error && !base)
    content = <LoadError error={request.error} onRetry={request.reload} />;
  else if (!draft) content = <FormSkeleton fields={3} />;
  else
    content = (
      <form id={FORM_ID} noValidate onSubmit={(event) => void submit(event)}>
        <FieldGroup>
          {problem === 'session' ? <SessionExpiredAlert inline /> : null}
          {problem === 'forbidden' ? (
            <Alert variant='destructive'>
              <AlertDescription>
                {t('attachmentSettings.policy.forbidden')}
              </AlertDescription>
            </Alert>
          ) : null}
          {problem === 'invalid' ? (
            <Alert variant='destructive'>
              <AlertDescription>
                {t('attachmentSettings.policy.invalid')}
              </AlertDescription>
            </Alert>
          ) : null}
          {problem === 'changed' ? (
            <Alert variant='destructive'>
              <AlertDescription className='flex flex-col items-start gap-2'>
                <span>{t('attachmentSettings.policy.changed')}</span>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => {
                    if (!latest) return;
                    setBase(latest);
                    setDraft(draftOf(latest.values));
                    setProblem(undefined);
                    setErrors({});
                    sizeRef.current?.focus();
                  }}
                >
                  {t('attachmentSettings.policy.loadLatest')}
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}
          {problem === 'unknown' || problem === 'notSaved' ? (
            <Alert variant='destructive'>
              <AlertDescription className='flex flex-col items-start gap-2'>
                <span>
                  {problem === 'unknown'
                    ? t('attachmentSettings.policy.unknown')
                    : t('attachmentSettings.policy.notSaved')}
                </span>
                {problem === 'unknown' ? (
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    onClick={() => void check()}
                  >
                    {t('attachmentSettings.policy.check')}
                  </Button>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}
          <Field data-invalid={errors.maxFileSizeMb ? true : undefined}>
            <FieldLabel htmlFor={`${FORM_ID}-size`}>
              {t('attachmentSettings.policy.maxSize')}
              <RequiredMark />
            </FieldLabel>
            <InputGroup className='sm:w-40'>
              <InputGroupInput
                ref={sizeRef}
                id={`${FORM_ID}-size`}
                inputMode='numeric'
                value={draft.maxFileSizeMb}
                disabled={readOnly}
                aria-invalid={errors.maxFileSizeMb ? true : undefined}
                onChange={(event) =>
                  change({ maxFileSizeMb: event.target.value })
                }
                onBlur={(event) => {
                  const number = wholeNumber(event.target.value);
                  if (number !== null)
                    change({ maxFileSizeMb: String(number) });
                }}
              />
              <InputGroupAddon align='inline-end'>
                <InputGroupText>
                  {t('attachmentSettings.policy.unitMb')}
                </InputGroupText>
              </InputGroupAddon>
            </InputGroup>
            {errors.maxFileSizeMb ? (
              <FieldError>{errors.maxFileSizeMb}</FieldError>
            ) : null}
          </Field>
          <Field data-invalid={errors.maxFiles ? true : undefined}>
            <FieldLabel htmlFor={`${FORM_ID}-count`}>
              {t('attachmentSettings.policy.maxFiles')}
              <RequiredMark />
            </FieldLabel>
            <InputGroup className='sm:w-40'>
              <InputGroupInput
                id={`${FORM_ID}-count`}
                inputMode='numeric'
                value={draft.maxFiles}
                disabled={readOnly}
                aria-invalid={errors.maxFiles ? true : undefined}
                onChange={(event) => change({ maxFiles: event.target.value })}
                onBlur={(event) => {
                  const number = wholeNumber(event.target.value);
                  if (number !== null) change({ maxFiles: String(number) });
                }}
              />
              <InputGroupAddon align='inline-end'>
                <InputGroupText>
                  {t('attachmentSettings.policy.unitFiles')}
                </InputGroupText>
              </InputGroupAddon>
            </InputGroup>
            {errors.maxFiles ? (
              <FieldError>{errors.maxFiles}</FieldError>
            ) : null}
          </Field>
          <Field data-invalid={errors.blocked ? true : undefined}>
            <FieldLabel htmlFor={`${FORM_ID}-blocked`}>
              {t('attachmentSettings.policy.blocked')}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-blocked`}
              value={draft.blocked}
              disabled={readOnly}
              autoComplete='off'
              aria-invalid={errors.blocked ? true : undefined}
              onChange={(event) => change({ blocked: event.target.value })}
              // Normalized only on blur, so typing (and an IME) is never interrupted (A7).
              onBlur={(event) =>
                change({ blocked: extensionsOf(event.target.value).join(', ') })
              }
            />
            <FieldDescription>
              {t('attachmentSettings.policy.blockedHint')}
            </FieldDescription>
            {errors.blocked ? <FieldError>{errors.blocked}</FieldError> : null}
          </Field>
          <p className='text-sm text-muted-foreground'>
            {t('attachmentSettings.policy.activeNote')}
          </p>
        </FieldGroup>
      </form>
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 ref={titleRef} tabIndex={-1} className='outline-none'>
            {t('attachmentSettings.policy.title')}
          </h2>
        </CardTitle>
        <CardDescription>
          {t('attachmentSettings.policy.description')}
          {!update.isPending && readOnly ? (
            <span className='block'>
              {t('attachmentSettings.policy.readOnly')}
            </span>
          ) : null}
        </CardDescription>
      </CardHeader>
      <CardContent>{content}</CardContent>
      {draft && !readOnly ? (
        <CardFooter className='justify-end'>
          <Button
            type='submit'
            form={FORM_ID}
            disabled={saving || problem === 'changed'}
            focusableWhenDisabled
          >
            {saving ? <Spinner data-icon='inline-start' /> : null}
            {saving ? t('actions.saving') : t('actions.save')}
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  );
}

function StorageCard({
  request,
}: {
  readonly request: ReturnType<typeof useListData<{ data: Storage }>>;
}): ReactElement {
  const { t } = useTranslation();
  const locale = useAttachmentLocale();
  const policy = useListData<{ data: { unattachedRetentionHours: number } }>(
    'uploadPolicy',
  );
  const hours = policy.data?.data.unattachedRetentionHours;
  const storage = request.data?.data;
  const count = (files: number, bytes: number) =>
    t('attachmentSettings.storage.count', {
      count: files,
      size: formatSize(bytes, locale),
    });
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t('attachmentSettings.storage.title')}</h2>
        </CardTitle>
        <CardDescription>
          {t('attachmentSettings.storage.description')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {request.error && !storage ? (
          <LoadError error={request.error} onRetry={request.reload} />
        ) : !storage ? (
          <div
            role='status'
            aria-label={t('status.loading')}
            className='flex flex-col gap-2'
          >
            <Skeleton className='h-5 w-48' />
            <Skeleton className='h-5 w-56' />
            <Skeleton className='h-5 w-40' />
          </div>
        ) : (
          <dl className='grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-sm'>
            <dt className='text-muted-foreground'>
              {t('attachmentSettings.storage.disk')}
            </dt>
            <dd className='break-words'>{storage.disk}</dd>
            <dt className='text-muted-foreground'>
              {t('attachmentSettings.storage.files')}
            </dt>
            <dd className='tabular-nums'>
              {count(storage.files, storage.bytes)}
            </dd>
            <dt className='text-muted-foreground'>
              {t('attachmentSettings.storage.unattached')}
            </dt>
            <dd className='flex flex-col gap-0.5'>
              <span className='tabular-nums'>
                {count(storage.unattachedFiles, storage.unattachedBytes)}
              </span>
              {hours !== undefined ? (
                <span className='text-muted-foreground'>
                  {t('attachmentSettings.storage.retention', { count: hours })}
                </span>
              ) : null}
            </dd>
          </dl>
        )}
      </CardContent>
    </Card>
  );
}
