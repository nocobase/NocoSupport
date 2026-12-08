import { useApiClient, useToaster } from '@nocobase/app-client';
import { useDemoMode } from '@nocobase/app-plugin-demo-mode/client';
import { DemoModeSettings } from '@nocobase/app-plugin-demo-mode/client/settings';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useRef, useState } from 'react';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { StatusBadge } from '#components/status-badge';
import { Alert, AlertDescription, AlertTitle } from '#components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';
import { useSettledCan } from '#hooks/use-settled-can';
import { Progress } from '#components/ui/progress';

import { operationKey } from '../attachments/types.js';
import { reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { FormSkeleton } from '../skeletons.js';

import { announceDemoDataChange } from './events.js';

/** The demo dataset as `GET /demoData` answers it (server/support/demo/service.ts `DemoStatus`). */
export interface DemoStatus {
  readonly status: 'none' | 'importing' | 'present' | 'removing' | 'failed';
  readonly languages: readonly string[];
  readonly language: string | null;
  readonly action: 'import' | 'clear' | null;
  readonly progress: number;
  readonly error: string | null;
  readonly startedAt: string | null;
  readonly importedAt: string | null;
  readonly counts: Readonly<Record<string, number>>;
  readonly accounts: readonly {
    readonly userId: string;
    readonly username: string | null;
    readonly email: string;
    readonly name: string;
    readonly role: 'supervisor' | 'agent' | 'customer';
    /** Only for whoever may import and remove the dataset. */
    readonly password: string | null;
  }[];
}

const PATH = 'demoData';
/** How often the page asks how a run stands. */
const POLL_MS = 1000;
const COUNTS = [
  'companies',
  'contacts',
  'companyServices',
  'tickets',
  'tasks',
  'approvals',
  'services',
  'tags',
  'accounts',
] as const;

type Action = 'import' | 'clear';
type Problem = 'session' | 'forbidden' | 'refused' | 'failed';

const TONES = {
  none: 'neutral',
  importing: 'info',
  removing: 'info',
  present: 'success',
  failed: 'danger',
} as const;

/**
 * Route `/settings/demo-data`: the demo dataset's state, its records and accounts, importing it and removing it, each
 * after a confirmation. A run goes on in the background; the page asks how it stands every second until it is
 * over and says the outcome in a toast. Behind the settings item `support.demoData`: `read` to see, `update` to act.
 * On a public demo deployment (Demo Mode) the plugin's read-only page stands in for it: the plugin imports and resets
 * the dataset there, and the write guard would refuse this page's import and removal.
 */
export default function DemoDataPage(): ReactElement {
  return useDemoMode() ? <DemoModeData /> : <InstallationDemoData />;
}

/** Demo Mode's status, daily reset and account entry links, from the plugin. */
function DemoModeData(): ReactElement {
  return (
    <PageContainer>
      <DemoModeSettings />
    </PageContainer>
  );
}

function InstallationDemoData(): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const api = useApiClient();
  const toaster = useToaster();
  // Settled: the import changes the administrator's permissions while this page watches it.
  const update = useSettledCan({
    resource: { type: 'settings', id: 'support.demoData' },
    action: 'update',
  });
  const request = useListData<{ data: DemoStatus }>(PATH, {
    keepPreviousData: true,
  });
  const [confirming, setConfirming] = useState<Action>();
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const [language, setLanguage] = useState<string>();
  // One operation key per confirmation: sending it again after an unclear answer starts nothing twice.
  const keyRef = useRef<string | undefined>(undefined);
  const previousRef = useRef<DemoStatus['status'] | undefined>(undefined);

  const demo = request.data?.data;
  const running = demo?.status === 'importing' || demo?.status === 'removing';
  const reload = request.reload;

  // Asked again a moment after each answer (or failure), whether or not the progress moved: keyed on the progress, an
  // answer with the same figure asked nothing more, and the page stood still. The banner above asks the same way.
  const waiting = request.loading;
  useEffect(() => {
    if (!running || waiting) return;
    const timer = setTimeout(reload, POLL_MS);
    return () => clearTimeout(timer);
  }, [running, reload, waiting]);

  // The outcome of a run this page watched, once it is over.
  useEffect(() => {
    const before = previousRef.current;
    const now = demo?.status;
    previousRef.current = now;
    if (!now || (before !== 'importing' && before !== 'removing')) return;
    if (before === 'importing' && now === 'present')
      toaster.show({ type: 'success', title: t('demoData.imported') });
    else if (before === 'removing' && now === 'none')
      toaster.show({ type: 'success', title: t('demoData.removed') });
    else if (now === 'failed')
      toaster.show({
        type: 'error',
        title: t(
          before === 'importing'
            ? 'demoData.importFailed'
            : 'demoData.removeFailed',
        ),
      });
  }, [demo?.status, t, toaster]);

  const languages = demo?.languages ?? [];
  const chosen =
    language && languages.includes(language)
      ? language
      : (languages.find((value) => locale.startsWith(value.slice(0, 2))) ??
        languages[0]);

  function open(action: Action): void {
    keyRef.current = operationKey();
    setProblem(undefined);
    setConfirming(action);
  }

  async function run(action: Action): Promise<void> {
    if (sending) return;
    setSending(true);
    try {
      const { data } = await api.request<{ data: DemoStatus }>({
        path: action === 'import' ? 'demoData/import' : 'demoData/clear',
        method: 'POST',
        headers: { 'Idempotency-Key': keyRef.current ?? operationKey() },
        json: action === 'import' ? { language: chosen } : {},
      });
      previousRef.current = action === 'import' ? 'importing' : 'removing';
      request.replaceData({ data });
      announceDemoDataChange();
      setConfirming(undefined);
    } catch (error: unknown) {
      const status = statusOf(error);
      setConfirming(undefined);
      if (status === 401) setProblem('session');
      else if (status === 403) setProblem('forbidden');
      else if (status === 400 || status === 409 || reasonOf(error))
        setProblem('refused');
      else setProblem('failed');
      // Whatever happened, the page shows how the dataset stands now.
      reload();
    } finally {
      setSending(false);
    }
  }

  const dateTime = (value: string | null) =>
    value
      ? new Intl.DateTimeFormat(locale, {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(value))
      : '';

  let content: ReactElement;
  if (request.error && !demo)
    content = <LoadError error={request.error} onRetry={reload} />;
  else if (!demo) content = <FormSkeleton fields={4} />;
  else {
    const readOnly = !update.can;
    const canImport = demo.status === 'none' && !readOnly;
    const canRemove =
      (demo.status === 'present' || demo.status === 'failed') && !readOnly;
    // Every colleague, but one customer only: the rest sign in the same way, and listing them all would be a long page.
    const firstCustomer = demo.accounts.find(
      (account) => account.role === 'customer',
    );
    const shownAccounts = demo.accounts.filter(
      (account) => account.role !== 'customer' || account === firstCustomer,
    );
    const hiddenCustomers = demo.accounts.length - shownAccounts.length;
    content = (
      <div className='flex flex-col gap-6'>
        {problem === 'session' ? <SessionExpiredAlert inline /> : null}
        {problem && problem !== 'session' ? (
          <Alert variant='destructive'>
            <AlertDescription>
              {t(`demoData.problems.${problem}`)}
            </AlertDescription>
          </Alert>
        ) : null}
        <Card>
          <CardHeader>
            <CardTitle className='flex flex-wrap items-center gap-2'>
              {t('demoData.statusTitle')}
              <StatusBadge tone={TONES[demo.status]} size='sm'>
                {t(`demoData.status.${demo.status}`)}
              </StatusBadge>
            </CardTitle>
            <CardDescription>
              {demo.status === 'present'
                ? t('demoData.presentSince', {
                    date: dateTime(demo.importedAt),
                  })
                : t(`demoData.statusHint.${demo.status}`)}
            </CardDescription>
          </CardHeader>
          <CardContent className='flex flex-col gap-4'>
            {running ? (
              <div className='flex flex-col gap-2' role='status'>
                <div className='flex items-center justify-between gap-3 text-sm'>
                  <span>{t(`demoData.${demo.status}`)}</span>
                  <span className='text-xs text-muted-foreground tabular-nums'>
                    {Math.round(demo.progress)}%
                  </span>
                </div>
                <Progress
                  value={Math.round(demo.progress)}
                  aria-label={t(`demoData.${demo.status}`)}
                />
              </div>
            ) : null}
            {demo.status === 'failed' ? (
              <Alert variant='destructive'>
                <AlertTitle>
                  {t(
                    demo.action === 'clear'
                      ? 'demoData.removeFailed'
                      : 'demoData.importFailed',
                  )}
                </AlertTitle>
                <AlertDescription>
                  {demo.error ? `${demo.error} ` : ''}
                  {t('demoData.failedHint')}
                </AlertDescription>
              </Alert>
            ) : null}
            {demo.status !== 'none' ? (
              // Each count a small tile, its number over its name, so they sit in one row across the card at its full
              // width rather than each name far from its number.
              <dl className='grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9'>
                {COUNTS.map((key) => (
                  <div
                    key={key}
                    className='flex flex-col-reverse gap-0.5 rounded-lg bg-muted/60 px-3 py-2'
                  >
                    <dt className='truncate text-xs text-muted-foreground'>
                      {t(`demoData.counts.${key}`)}
                    </dt>
                    <dd className='text-lg font-semibold tabular-nums'>
                      {demo.counts[key] ?? 0}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className='text-sm text-muted-foreground'>
                {t('demoData.contents')}
              </p>
            )}
            {demo.accounts.length > 0 ? (
              <div className='flex flex-col gap-2'>
                <h3 className='text-sm font-medium'>
                  {t('demoData.accountsTitle')}
                </h3>
                <ul className='flex flex-col gap-1 text-sm'>
                  {shownAccounts.map((account) => (
                    <li
                      key={account.userId}
                      className='flex flex-wrap items-center gap-x-3 gap-y-1'
                    >
                      <code className='rounded bg-muted px-1.5 py-0.5 text-xs'>
                        {account.username ?? account.email}
                      </code>
                      <span>{account.name}</span>
                      <span className='text-muted-foreground'>
                        {t(`demoData.roles.${account.role}`)}
                      </span>
                      {account.password ? (
                        <span className='text-muted-foreground'>
                          {t('demoData.password')}{' '}
                          <code className='rounded bg-muted px-1.5 py-0.5 text-xs text-foreground'>
                            {account.password}
                          </code>
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {hiddenCustomers > 0 ? (
                  <p className='text-sm text-muted-foreground'>
                    {t('demoData.moreCustomers', { count: hiddenCustomers })}
                  </p>
                ) : null}
                <p className='text-xs text-muted-foreground'>
                  {t('demoData.accountsHint')}
                </p>
              </div>
            ) : null}
            {canImport && languages.length > 1 ? (
              <label className='flex items-center gap-3 text-sm'>
                <span className='shrink-0'>{t('demoData.language')}</span>
                <Select
                  value={chosen}
                  onValueChange={(value) => value && setLanguage(String(value))}
                >
                  <SelectTrigger className='w-40'>
                    <SelectValue>
                      {(value: string) => t(`demoData.languages.${value}`)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {languages.map((value) => (
                      <SelectItem key={value} value={value}>
                        {t(`demoData.languages.${value}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            ) : null}
            {readOnly ? (
              <p className='text-sm text-muted-foreground'>
                {t('demoData.readOnly')}
              </p>
            ) : null}
          </CardContent>
          {readOnly ? null : (
            <CardFooter className='flex flex-wrap gap-2'>
              <Button
                disabled={!canImport || sending}
                onClick={() => open('import')}
              >
                {t('demoData.import')}
              </Button>
              <Button
                variant='destructive'
                disabled={!canRemove || sending}
                onClick={() => open('clear')}
              >
                {t('demoData.remove')}
              </Button>
            </CardFooter>
          )}
        </Card>
      </div>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('demoData.title')}
        description={t('demoData.description')}
      />
      {content}
      <AlertDialog
        open={confirming !== undefined}
        onOpenChange={(next) => {
          if (!next && !sending) setConfirming(undefined);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(
                confirming === 'clear'
                  ? 'demoData.confirmRemove.title'
                  : 'demoData.confirmImport.title',
              )}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                confirming === 'clear'
                  ? 'demoData.confirmRemove.description'
                  : 'demoData.confirmImport.description',
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={sending}>
              {t('demoData.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              variant={confirming === 'clear' ? 'destructive' : 'default'}
              disabled={sending}
              onClick={(event) => {
                event.preventDefault();
                if (confirming) void run(confirming);
              }}
            >
              {sending ? <Spinner /> : null}
              {t(
                confirming === 'clear'
                  ? 'demoData.confirmRemove.action'
                  : 'demoData.confirmImport.action',
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageContainer>
  );
}
