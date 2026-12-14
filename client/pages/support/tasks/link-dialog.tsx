import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, type ReactNode, useState } from 'react';

import { useLocation, useNavigate } from 'react-router';

import { FeedbackForm } from '#components/feedback-form';
import { RouteDialog } from '#components/route-dialog';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';

import {
  type CodedOption,
  RemoteMultiPicker,
  RemotePicker,
} from '../remote-picker.js';
import { RequiredMark } from '../required-mark.js';
import type { Named } from '../types.js';

const FORM_ID = 'task-link-form';

/** How a link attempt ended, as the dialog shows it (design §3.4, §3.7). */
export type LinkOutcome =
  /** Linked: the dialog closes, then `after` runs (focus on the new row). */
  | { readonly kind: 'linked'; readonly after?: () => void }
  /** The record the dialog is opened from is gone: only Close remains (R3). */
  | { readonly kind: 'gone'; readonly message: string }
  /** The picked record is gone: the picker is cleared and searched again. */
  | { readonly kind: 'pickedGone'; readonly message: string }
  | { readonly kind: 'failed'; readonly message: string }
  /** Several were picked and some did not link: those stay picked, with the message, for another try. */
  | {
      readonly kind: 'some';
      readonly message: string;
      readonly remaining: readonly CodedOption[];
    };

/**
 * A one-picker link dialog, shared by Link ticket (on a task) and Link existing task (on a ticket). Default width
 * (`sm:max-w-2xl`): its options carry a number, a title and a company (design §12 review 9).
 */
interface LinkDialogProps {
  readonly title: string;
  readonly fieldLabel: string;
  readonly placeholder: string;
  readonly requiredMessage: string;
  readonly confirmLabel: string;
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly toOption: (row: never) => Named;
  /** What marks a record before its name, in the list and once chosen. */
  readonly mark?: (option: Named) => ReactNode;
  /** Links the picked record and says how it went; the dialog shows the outcome or closes. */
  readonly onLink?: (picked: Named) => Promise<LinkOutcome>;
  /** Given instead of `onLink`: several are picked, as chips, and linked together. */
  readonly onLinkMany?: (
    picked: readonly CodedOption[],
  ) => Promise<LinkOutcome>;
}

export function LinkDialog(props: LinkDialogProps): ReactElement {
  const [submitting, setSubmitting] = useState(false);
  const [gone, setGone] = useState<string>();
  return (
    <RouteDialog
      title={props.title}
      beforeClose={() => !submitting}
      footer={
        <LinkFooter
          gone={gone !== undefined}
          submitting={submitting}
          confirmLabel={props.confirmLabel}
        />
      }
    >
      {gone ? (
        <Alert variant='destructive'>
          <AlertDescription>{gone}</AlertDescription>
        </Alert>
      ) : (
        <LinkForm
          {...props}
          submitting={submitting}
          onSubmittingChange={setSubmitting}
          onGone={setGone}
        />
      )}
    </RouteDialog>
  );
}

function LinkFooter({
  gone,
  submitting,
  confirmLabel,
}: {
  readonly gone: boolean;
  readonly submitting: boolean;
  readonly confirmLabel: string;
}): ReactElement {
  const { t } = useTranslation();
  const { close } = useRouteOverlay();
  // The record the dialog was opened from is gone: linking again is bound to fail, so only Close remains (R3).
  if (gone)
    return (
      <Button type='button' variant='outline' onClick={() => void close()}>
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
      <Button type='submit' form={FORM_ID} disabled={submitting}>
        {submitting ? <Spinner data-icon='inline-start' /> : null}
        {confirmLabel}
      </Button>
    </>
  );
}

function LinkForm({
  fieldLabel,
  placeholder,
  requiredMessage,
  path,
  query,
  toOption,
  mark,
  onLink,
  onLinkMany,
  submitting,
  onSubmittingChange,
  onGone,
}: LinkDialogProps & {
  readonly submitting: boolean;
  readonly onSubmittingChange: (submitting: boolean) => void;
  readonly onGone: (message: string) => void;
}): ReactElement {
  const navigate = useNavigate();
  const location = useLocation();
  const [picked, setPicked] = useState<Named | null>(null);
  const [many, setMany] = useState<readonly CodedOption[]>([]);
  const [error, setError] = useState<string>();
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<string>();
  // A new key remounts the picker: cleared, and searched again (design §3.4).
  const [pickerKey, setPickerKey] = useState(0);

  async function submit(): Promise<void> {
    if (submitting) return;
    if (onLinkMany ? many.length === 0 : !picked) {
      setChecking(true);
      setError(requiredMessage);
      document.getElementById(`${FORM_ID}-picker`)?.focus();
      return;
    }
    onSubmittingChange(true);
    setFailure(undefined);
    let outcome: LinkOutcome;
    try {
      outcome = onLinkMany ? await onLinkMany(many) : await onLink!(picked!);
    } finally {
      onSubmittingChange(false);
    }
    if (outcome.kind === 'linked') {
      // Linked: the dialog closes without asking to discard the choice. By navigating, as closing does: `close()` does
      // nothing while the form's save runs.
      await navigate(
        { pathname: '..', search: location.search },
        { replace: true },
      );
      outcome.after?.();
    } else if (outcome.kind === 'gone') onGone(outcome.message);
    else if (outcome.kind === 'pickedGone') {
      setFailure(outcome.message);
      setPicked(null);
      setPickerKey((key) => key + 1);
    } else if (outcome.kind === 'some') {
      setFailure(outcome.message);
      setMany(outcome.remaining);
    } else setFailure(outcome.message);
  }

  return (
    <FeedbackForm
      id={FORM_ID}
      noValidate
      values={() => ({
        picked: picked?.id ?? null,
        many: many.map((option) => option.id),
      })}
      savedValues={{ picked: null, many: [] }}
      onSubmit={async () => {
        await submit();
      }}
    >
      <FieldGroup>
        {failure ? (
          <Alert variant='destructive'>
            <AlertDescription>{failure}</AlertDescription>
          </Alert>
        ) : null}
        <Field data-invalid={error ? true : undefined}>
          <FieldLabel htmlFor={`${FORM_ID}-picker`}>
            {fieldLabel}
            <RequiredMark />
          </FieldLabel>
          {onLinkMany ? (
            <RemoteMultiPicker
              id={`${FORM_ID}-picker`}
              path={path}
              query={query}
              toOption={toOption}
              value={many}
              onChange={(value) => {
                setMany(value);
                if (checking)
                  setError(value.length ? undefined : requiredMessage);
              }}
              invalid={Boolean(error)}
              placeholder={placeholder}
              aria-label={fieldLabel}
            />
          ) : (
            <RemotePicker
              key={pickerKey}
              id={`${FORM_ID}-picker`}
              path={path}
              query={query}
              toOption={toOption}
              mark={mark}
              value={picked}
              onChange={(value) => {
                setPicked(value);
                if (checking) setError(value ? undefined : requiredMessage);
              }}
              invalid={Boolean(error)}
              placeholder={placeholder}
            />
          )}
          {error ? <FieldError>{error}</FieldError> : null}
        </Field>
      </FieldGroup>
    </FeedbackForm>
  );
}
