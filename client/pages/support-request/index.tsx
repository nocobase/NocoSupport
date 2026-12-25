import { useApiClient, useSubmission } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { CircleCheckIcon } from 'lucide-react';
import {
  type FormEvent,
  type ReactElement,
  type ReactNode,
  useState,
} from 'react';

import { Button } from '#components/ui/button';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';
import { Textarea } from '#components/ui/textarea';
import { useListData } from '#hooks/use-list-data';
import { useShellConfig } from '#lib/shell-config';

import { ThemedLogo } from '../../layouts/components/app-brand.js';
import { inFrame } from '../../routing/embedding.js';
import { reasonOf, statusOf } from '../support/errors.js';
import { NameCounter } from '../support/name-input.js';
import {
  nameLimit,
  nameMaxLength,
  nameWidth,
  RECORD_NAME_MAX,
  REQUEST_TEXT_MAX,
  TICKET_TITLE_MAX,
} from '../support/name-width.js';
import { RequiredMark } from '../support/required-mark.js';
import { FormFailure } from '../support/form-failure.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/**
 * How much each field may say, by width as a name is held (`name-width.ts`), and its column; as the server takes them
 * (`server/routes/support/web-form.ts`). The address is held by its length alone.
 */
const WIDTHS: Readonly<
  Partial<
    Record<keyof Values, { readonly max: number; readonly column: number }>
  >
> = {
  name: { max: RECORD_NAME_MAX, column: 120 },
  company: { max: RECORD_NAME_MAX, column: 255 },
  title: { max: TICKET_TITLE_MAX, column: 255 },
  description: { max: REQUEST_TEXT_MAX, column: REQUEST_TEXT_MAX * 4 },
};
const EMPTY = { name: '', email: '', company: '', title: '', description: '' };
type Values = typeof EMPTY;

/** Route `/support-request`: where someone without an account sends a request. */
export default function SupportRequestPage(): ReactElement {
  const { t } = useTranslation();
  const request = useListData<{ data: { readonly open: boolean } }>(
    'publicForm',
  );
  const [sentTo, setSentTo] = useState<string | null>(null);
  const open = request.data?.data.open;
  // Shown inside another site's page (the embed code in the web form's settings), it is that site's: it goes without
  // NocoSupport's logo and the room around it.
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [framed] = useState(inFrame);
  const body =
    request.loading && !request.data ? (
      <Spinner className='mx-auto' />
    ) : request.error || !open ? (
      <section className='flex flex-col gap-2'>
        <h1 className='text-xl font-semibold'>
          {t('supportRequest.closedTitle')}
        </h1>
        <p className='text-sm text-muted-foreground'>
          {t('supportRequest.closed')}
        </p>
      </section>
    ) : sentTo !== null ? (
      <section className='flex flex-col items-center gap-3 py-4 text-center'>
        <CircleCheckIcon className='size-10 text-primary' />
        <h1 className='text-xl font-semibold'>
          {t('supportRequest.sentTitle')}
        </h1>
        <p className='text-sm text-muted-foreground'>
          {t('supportRequest.sent', { email: sentTo })}
        </p>
        <Button
          variant='outline'
          className='mt-2'
          onClick={() => setSentTo(null)}
        >
          {t('supportRequest.another')}
        </Button>
      </section>
    ) : (
      <RequestForm onSent={setSentTo} />
    );
  return framed ? (
    <main className='mx-auto w-full max-w-xl px-4 py-6'>{body}</main>
  ) : (
    <StandalonePage>{body}</StandalonePage>
  );
}

/**
 * The page opened at its own address: the form in a card on a quiet ground, under the logo, centred as a sign-in page
 * is. Inside another site's page it is that page's, and shows the form alone.
 */
function StandalonePage({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const { brand } = useShellConfig();
  return (
    <div className='min-h-svh bg-muted/50'>
      <main className='mx-auto flex w-full max-w-xl flex-col items-center gap-8 px-4 py-12 sm:py-16'>
        {brand.customLogo ? (
          <div className='h-10 max-w-full'>
            <ThemedLogo
              alt={brand.title}
              className='h-full w-auto object-contain'
              dark={brand.logo.dark}
              fallback={
                <span className='flex h-full items-center font-heading text-xl font-semibold'>
                  {brand.title}
                </span>
              }
              light={brand.logo.light}
            />
          </div>
        ) : (
          // The default logo's image has room above and below, which the margin takes back, as on the sign-in page.
          <ThemedLogo
            alt={t('app.title')}
            className='-my-2 h-[2.648rem] w-auto'
            dark={brand.logo.dark}
            fallback={
              <span className='font-heading text-xl font-semibold'>
                {t('app.title')}
              </span>
            }
            light={brand.logo.light}
          />
        )}
        <div className='w-full rounded-2xl border bg-card p-6 shadow-sm sm:p-8'>
          {children}
        </div>
      </main>
    </div>
  );
}

function RequestForm({
  onSent,
}: {
  readonly onSent: (email: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [values, setValues] = useState<Values>(EMPTY);
  const [website, setWebsite] = useState('');
  const [errors, setErrors] = useState<
    Partial<Record<keyof Values | 'root', string>>
  >({});
  const submission = useSubmission({ scope: 'publicForm/requests' });
  const busy = submission.submitting;

  const set = (name: keyof Values, value: string) => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  };

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (busy || submission.pending) return;
    const next: typeof errors = {};
    for (const name of [
      'name',
      'email',
      'company',
      'title',
      'description',
    ] as const)
      if (!values[name].trim()) next[name] = t('supportRequest.required');
      else if (
        WIDTHS[name] &&
        nameWidth(values[name].trim()) > WIDTHS[name].max
      )
        next[name] = t('support.nameTooLong', nameLimit(WIDTHS[name].max));
    if (values.email.trim() && !EMAIL.test(values.email.trim()))
      next.email = t('supportRequest.invalidEmail');
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    setErrors({});
    const json = {
      name: values.name.trim(),
      email: values.email.trim(),
      company: values.company.trim(),
      title: values.title.trim(),
      description: values.description.trim(),
      ...(website ? { website } : {}),
    };
    try {
      const sent = await submission.run(json, async (key, signal) => {
        await api.request({
          path: 'publicForm/requests',
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          signal,
          json,
        });
        return true;
      });
      if (sent) onSent(json.email);
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      setErrors({
        root:
          reason === 'FORM_RATE_LIMITED' || statusOf(failure) === 429
            ? t('supportRequest.rateLimited')
            : reason === 'FORM_CLOSED'
              ? t('supportRequest.closed')
              : t('supportRequest.failed'),
      });
    }
  }

  // A field's label, and on its right how much it says against the most it may.
  const labelRow = (name: keyof Values, label: string, required: boolean) => (
    <div className='flex items-center justify-between gap-3'>
      <FieldLabel htmlFor={`request-${name}`}>
        {label}
        {required ? <RequiredMark /> : null}
      </FieldLabel>
      {WIDTHS[name] ? (
        <NameCounter max={WIDTHS[name].max} value={values[name]} />
      ) : null}
    </div>
  );

  const field = (
    name: keyof Values,
    label: string,
    required: boolean,
    type = 'text',
    maxLength = 255,
  ) => (
    <Field data-invalid={Boolean(errors[name])}>
      {labelRow(name, label, required)}
      <Input
        id={`request-${name}`}
        type={type}
        maxLength={
          WIDTHS[name]
            ? nameMaxLength(WIDTHS[name].max, WIDTHS[name].column)
            : maxLength
        }
        value={values[name]}
        aria-invalid={errors[name] ? true : undefined}
        onChange={(event) => set(name, event.target.value)}
      />
      <FieldError
        errors={[errors[name] ? { message: errors[name] } : undefined]}
      />
    </Field>
  );

  return (
    <section className='flex flex-col gap-6'>
      <div className='flex flex-col gap-2'>
        <h1 className='text-xl font-semibold'>{t('supportRequest.title')}</h1>
        <p className='text-sm text-muted-foreground'>
          {t('supportRequest.description')}
        </p>
      </div>
      <form noValidate onSubmit={(event) => void submit(event)}>
        <FieldGroup>
          {errors.root && !submission.pending ? (
            <FormFailure message={errors.root} />
          ) : null}
          <div className='grid gap-5 sm:grid-cols-2'>
            {field('name', t('supportRequest.name'), true)}
            {field('email', t('supportRequest.email'), true, 'email', 320)}
          </div>
          {field('company', t('supportRequest.company'), true)}
          {field('title', t('supportRequest.subject'), true)}
          <Field data-invalid={Boolean(errors.description)}>
            {labelRow('description', t('supportRequest.message'), true)}
            <Textarea
              id='request-description'
              rows={6}
              className='min-h-32'
              maxLength={nameMaxLength(REQUEST_TEXT_MAX, REQUEST_TEXT_MAX * 4)}
              value={values.description}
              aria-invalid={errors.description ? true : undefined}
              onChange={(event) => set('description', event.target.value)}
            />
            <FieldError
              errors={[
                errors.description
                  ? { message: errors.description }
                  : undefined,
              ]}
            />
          </Field>
          {/* People never see this; a bot filling in every field gives itself away. */}
          <div aria-hidden='true' className='absolute -left-[9999px] size-px'>
            <label htmlFor='request-website'>
              {t('supportRequest.honeypot')}
            </label>
            <Input
              id='request-website'
              name='website'
              tabIndex={-1}
              autoComplete='off'
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
            />
          </div>
          {/* Anonymous requests have no receipt lookup. Never replay a lost response automatically. */}
          {submission.pending && !busy ? (
            <div role='alert' className='space-y-2 text-sm'>
              <p>{t('support.unknownOutcome.message')}</p>
              <Button
                type='button'
                variant='outline'
                onClick={() => {
                  submission.acknowledgeOutcome('not-committed');
                  setErrors({});
                }}
              >
                {t('support.unknownOutcome.discard')}
              </Button>
            </div>
          ) : null}
          <Button
            type='submit'
            size='lg'
            className='w-full'
            disabled={busy || submission.pending}
          >
            {busy ? <Spinner data-icon='inline-start' /> : null}
            {t('supportRequest.send')}
          </Button>
        </FieldGroup>
      </form>
    </section>
  );
}
