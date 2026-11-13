import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { CircleCheckIcon } from 'lucide-react';
import {
  type FormEvent,
  type ReactElement,
  type ReactNode,
  useState,
} from 'react';

import { NocoSupportLogo } from '#components/brand-logo';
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

import { reasonOf, statusOf } from '../support/errors.js';
import { RequiredMark } from '../support/required-mark.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMPTY = { name: '', email: '', company: '', title: '', description: '' };
type Values = typeof EMPTY;

/**
 * Whether the page is shown inside another site's page (the embed code in the web form's settings): there it is that
 * site's, so it goes without NocoSupport's logo and the room around it. A frame from another origin may not be read,
 * which says it is one.
 */
function inFrame(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/** Route `/support-request`: where someone without an account sends a request. */
export default function SupportRequestPage(): ReactElement {
  const { t } = useTranslation();
  const request = useListData<{ data: { readonly open: boolean } }>(
    'publicForm',
  );
  const [sentTo, setSentTo] = useState<string | null>(null);
  const open = request.data?.data.open;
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
    <StandalonePage logoLabel={t('app.title')}>{body}</StandalonePage>
  );
}

/**
 * The page opened at its own address: the form in a card on a quiet ground, under the logo, centred as a sign-in page
 * is. Inside another site's page it is that page's, and shows the form alone.
 */
function StandalonePage({
  logoLabel,
  children,
}: {
  readonly logoLabel: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <div className='min-h-svh bg-muted/50'>
      <main className='mx-auto flex w-full max-w-xl flex-col items-center gap-8 px-4 py-12 sm:py-16'>
        <NocoSupportLogo
          role='img'
          aria-label={logoLabel}
          className='h-[1.655rem] w-auto'
        />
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
  const [busy, setBusy] = useState(false);

  const set = (name: keyof Values, value: string) => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  };

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    const next: typeof errors = {};
    for (const name of [
      'name',
      'email',
      'company',
      'title',
      'description',
    ] as const)
      if (!values[name].trim()) next[name] = t('supportRequest.required');
    if (values.email.trim() && !EMAIL.test(values.email.trim()))
      next.email = t('supportRequest.invalidEmail');
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.request({
        path: 'publicForm/requests',
        method: 'POST',
        json: {
          name: values.name.trim(),
          email: values.email.trim(),
          company: values.company.trim(),
          title: values.title.trim(),
          description: values.description.trim(),
          ...(website ? { website } : {}),
        },
      });
      onSent(values.email.trim());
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
    } finally {
      setBusy(false);
    }
  }

  const field = (
    name: keyof Values,
    label: string,
    required: boolean,
    type = 'text',
    maxLength = 255,
  ) => (
    <Field data-invalid={Boolean(errors[name])}>
      <FieldLabel htmlFor={`request-${name}`}>
        {label}
        {required ? <RequiredMark /> : null}
      </FieldLabel>
      <Input
        id={`request-${name}`}
        type={type}
        maxLength={maxLength}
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
          <div className='grid gap-5 sm:grid-cols-2'>
            {field('name', t('supportRequest.name'), true, 'text', 120)}
            {field('email', t('supportRequest.email'), true, 'email', 320)}
          </div>
          {field('company', t('supportRequest.company'), true)}
          {field('title', t('supportRequest.subject'), true)}
          <Field data-invalid={Boolean(errors.description)}>
            <FieldLabel htmlFor='request-description'>
              {t('supportRequest.message')}
              <RequiredMark />
            </FieldLabel>
            <Textarea
              id='request-description'
              rows={6}
              className='min-h-32'
              maxLength={10_000}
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
            <input
              id='request-website'
              name='website'
              tabIndex={-1}
              autoComplete='off'
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
            />
          </div>
          {errors.root ? (
            <FieldError errors={[{ message: errors.root }]} />
          ) : null}
          <Button type='submit' size='lg' className='w-full' disabled={busy}>
            {busy ? <Spinner data-icon='inline-start' /> : null}
            {t('supportRequest.send')}
          </Button>
        </FieldGroup>
      </form>
    </section>
  );
}
