import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import { cn } from 'cn';

import { NOTICE_TYPES, type NoticeType } from '../inbox/renderers/data.js';
import { changedRecord, isUncertain, statusOf } from '../support/errors.js';
import { LoadError } from '../support/load-error.js';

/** What `GET` / `PUT /me/notificationPreferences` answer (server report). */
interface Preferences {
  readonly types: Readonly<Record<NoticeType, boolean>>;
  /** 0 before the first save. */
  readonly version: number;
  readonly updatedAt: string | null;
}

const QUERY_KEY = ['support', 'notificationPreferences'] as const;

/** A type's name on this page: the inbox's label, the full one where the card's is short (New message). */
function preferenceLabel(t: (key: string) => string, type: NoticeType): string {
  return type === 'ticketCustomerMessage'
    ? t('supportInbox.types.ticketCustomerMessage.detailLabel')
    : t(`supportInbox.types.${type}.label`);
}

/**
 * Route `/account/notifications` (inbox design §8): the signed-in colleague's own choice of which notifications reach
 * their inbox, opened from the account menu and the inbox. Approvals waiting for me is always on; every other type is a switch that
 * applies at once (T4.3). Saves are queued, so each carries the version the previous one returned.
 */
export default function NotificationPreferencesPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const queryClient = useQueryClient();
  const request = useQuery({
    queryKey: QUERY_KEY,
    queryFn: ({ signal }) =>
      api.request<{ data: Preferences }>({
        path: 'me/notificationPreferences',
        signal,
      }),
    retry: false,
  });
  const record = request.data?.data;
  const [sessionEnded, setSessionEnded] = useState(false);
  const save = usePreferenceSaver(record, (next) =>
    queryClient.setQueryData(QUERY_KEY, { data: next }),
  );

  let content: ReactElement;
  if (request.error)
    content = (
      <LoadError error={request.error} onRetry={() => void request.refetch()} />
    );
  else if (!record) content = <PreferencesSkeleton />;
  else
    content = (
      <>
        <Card>
          <CardHeader>
            <CardTitle>{t('notificationPreferences.decisionsCard')}</CardTitle>
            <CardDescription>
              {t('notificationPreferences.decisionsCardDescription')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PreferenceRow
              label={t('notificationPreferences.approvalRequested')}
              description={t('notificationPreferences.approvalRequestedHint')}
              checked
              locked
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              {t('notificationPreferences.notificationsCard')}
            </CardTitle>
            <CardDescription>
              {t('notificationPreferences.notificationsCardDescription')}
            </CardDescription>
          </CardHeader>
          <CardContent className='flex flex-col divide-y'>
            {NOTICE_TYPES.map((type) => (
              <PreferenceRow
                key={type}
                label={preferenceLabel(t, type)}
                description={t(`notificationPreferences.hint.${type}`)}
                checked={save.shown(type)}
                saving={save.saving(type)}
                failure={save.failure(type)}
                onChange={(value) =>
                  save.change(type, value, () => setSessionEnded(true))
                }
                onRetry={() => save.retry(type, () => setSessionEnded(true))}
              />
            ))}
          </CardContent>
        </Card>
      </>
    );

  return (
    <PageContainer className='max-w-3xl'>
      <PageHeader
        title={t('notificationPreferences.title')}
        description={t('notificationPreferences.description')}
      />
      {sessionEnded ? <SessionExpiredAlert /> : null}
      {content}
    </PageContainer>
  );
}

function PreferencesSkeleton(): ReactElement {
  const { t } = useTranslation();
  return (
    <div
      role='status'
      aria-label={t('status.loading')}
      className='flex flex-col gap-6'
    >
      {[1, 4].map((rows) => (
        <div key={rows} className='flex flex-col gap-4 rounded-xl border p-6'>
          <Skeleton className='h-5 w-32' />
          <Skeleton className='h-4 w-2/3' />
          {Array.from({ length: rows }, (_, index) => (
            <div key={index} className='flex items-center justify-between'>
              <Skeleton className='h-4 w-48' />
              <Skeleton className='h-5 w-8 rounded-full' />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * One preference (inbox design §8.4): its label and when it is sent, and a switch named and described by them. While
 * its save runs the switch keeps focus (`aria-disabled`, read-only) with a spinner beside it; a save whose outcome is
 * unknown leaves a line with Retry until the next success.
 */
export function PreferenceRow({
  label,
  description,
  checked,
  locked = false,
  saving = false,
  failure = null,
  onChange,
  onRetry,
}: {
  readonly label: string;
  readonly description: string;
  readonly checked: boolean;
  /** Always on: shown, focusable, and saying why. */
  readonly locked?: boolean;
  readonly saving?: boolean;
  readonly failure?: string | null;
  readonly onChange?: (checked: boolean) => void;
  readonly onRetry?: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const labelId = `${id}-label`;
  const descriptionId = `${id}-description`;
  const inert = locked || saving;
  return (
    <div className='flex flex-col gap-2 py-3 first:pt-0 last:pb-0'>
      <div className='flex items-start justify-between gap-4'>
        <div className='flex min-w-0 flex-col gap-0.5'>
          <span id={labelId} className='text-sm font-medium'>
            {label}
          </span>
          <span id={descriptionId} className='text-sm text-muted-foreground'>
            {description}
          </span>
        </div>
        <div className='flex shrink-0 items-center gap-2 pt-0.5'>
          {saving ? (
            <Spinner
              className='size-4 text-muted-foreground'
              aria-label={t('notificationPreferences.saving')}
            />
          ) : null}
          <Switch
            aria-labelledby={labelId}
            aria-describedby={descriptionId}
            aria-disabled={inert || undefined}
            readOnly={inert}
            checked={checked}
            className={cn(inert && 'opacity-50')}
            onCheckedChange={(next: boolean) => {
              if (!inert) onChange?.(next);
            }}
          />
        </div>
      </div>
      {failure ? (
        <div className='flex flex-wrap items-center gap-2 text-sm text-destructive'>
          <span>{failure}</span>
          {onRetry ? (
            <Button variant='outline' size='sm' onClick={onRetry}>
              {t('status.retry')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

interface Pending {
  readonly value: boolean;
}

/**
 * Saves one type at a time, in the order they were switched (inbox design §8.4–8.5): each PUT sends only the changed
 * type with the version the last answer carried. A 409 shows the latest record and re-sends a change that still
 * differs, once; an unknown outcome switches back and offers Retry; 401 / 403 switch back.
 */
function usePreferenceSaver(
  record: Preferences | undefined,
  apply: (next: Preferences) => void,
) {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { refresh } = useAuthentication();
  const latestRef = useRef(record);
  useEffect(() => {
    if (record) latestRef.current = record;
  }, [record]);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  // The toast's Retry re-queues the change; `change` is defined below and reads `run`.
  const retryRef = useRef<
    (type: NoticeType, value: boolean, onSession: () => void) => void
  >(() => undefined);
  const [pending, setPending] = useState<Partial<Record<NoticeType, Pending>>>(
    {},
  );
  const [failures, setFailures] = useState<
    Partial<Record<NoticeType, { readonly value: boolean }>>
  >({});

  const label = useCallback(
    (type: NoticeType) => preferenceLabel(t, type),
    [t],
  );

  const put = useCallback(
    (type: NoticeType, value: boolean, version: number) =>
      api.request<{ data: Preferences }>({
        path: 'me/notificationPreferences',
        method: 'PUT',
        json: { version, types: { [type]: value } },
      }),
    [api],
  );

  const run = useCallback(
    async (
      type: NoticeType,
      value: boolean,
      onSession: () => void,
    ): Promise<void> => {
      const done = (next: Preferences) => {
        latestRef.current = next;
        apply(next);
        setFailures((current) => ({ ...current, [type]: undefined }));
        toaster.show({
          type: 'success',
          title: t(
            next.types[type]
              ? 'notificationPreferences.turnedOn'
              : 'notificationPreferences.turnedOff',
            { label: label(type) },
          ),
        });
      };
      try {
        const answer = await put(type, value, latestRef.current?.version ?? 0);
        done(answer.data);
      } catch (error: unknown) {
        const changed = changedRecord<Preferences>(error);
        if (changed) {
          latestRef.current = changed;
          apply(changed);
          if (changed.types[type] === value) {
            toaster.show({
              type: 'info',
              title: t('notificationPreferences.changedElsewhere'),
            });
            return;
          }
          try {
            const answer = await put(type, value, changed.version);
            done(answer.data);
          } catch (again: unknown) {
            const latestAgain = changedRecord<Preferences>(again);
            if (latestAgain) {
              latestRef.current = latestAgain;
              apply(latestAgain);
            }
            toaster.show({
              type: 'info',
              title: t('notificationPreferences.changedElsewhere'),
            });
          }
          return;
        }
        const status = statusOf(error);
        if (status === 401) {
          onSession();
          toaster.show({
            type: 'error',
            title: t('status.sessionExpired'),
            action: {
              label: t('actions.signInAgain'),
              onClick: () => void refresh(),
            },
          });
        } else if (status === 403)
          toaster.show({
            type: 'error',
            title: t('notificationPreferences.forbidden'),
          });
        else if (isUncertain(error)) {
          setFailures((current) => ({ ...current, [type]: { value } }));
          toaster.show({
            type: 'error',
            title: t('notificationPreferences.unknown', { label: label(type) }),
            action: {
              label: t('status.retry'),
              onClick: () => retryRef.current(type, value, onSession),
            },
          });
        } else
          toaster.show({
            type: 'error',
            title: t('notificationPreferences.failed', { label: label(type) }),
          });
      } finally {
        setPending((current) => ({ ...current, [type]: undefined }));
      }
    },
    [apply, label, put, refresh, t, toaster],
  );

  const change = useCallback(
    (type: NoticeType, value: boolean, onSession: () => void) => {
      setPending((current) => ({ ...current, [type]: { value } }));
      queueRef.current = queueRef.current.then(() =>
        run(type, value, onSession),
      );
    },
    [run],
  );
  useEffect(() => {
    retryRef.current = change;
  }, [change]);

  return {
    /** Where the switch stands: the change in flight, else the record. */
    shown: (type: NoticeType): boolean =>
      pending[type]?.value ?? record?.types[type] ?? true,
    saving: (type: NoticeType): boolean => pending[type] !== undefined,
    failure: (type: NoticeType): string | null =>
      failures[type]
        ? t('notificationPreferences.unknown', { label: label(type) })
        : null,
    change,
    retry: (type: NoticeType, onSession: () => void) => {
      const failed = failures[type];
      if (failed) change(type, failed.value, onSession);
    },
  };
}
