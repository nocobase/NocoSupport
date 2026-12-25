import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';
import { ReplyIcon } from 'lucide-react';

import { Hint } from '#components/hint';

import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import {
  Field,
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

import { reasonOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import type { Entry, TicketDetail } from '../tickets/types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { usePendingOutcome } from '../use-pending-outcome.js';

interface UsableTemplate {
  readonly id: string;
  readonly name: string;
  readonly language: string;
  readonly variables: readonly string[];
  readonly components: readonly {
    readonly type?: string;
    readonly text?: string;
  }[];
}

const VARIABLE = /\{\{\s*([a-z0-9_]+)\s*\}\}/gu;

/** What the customer will read, with what is not filled in yet left as it stands. */
function preview(
  template: UsableTemplate,
  values: Readonly<Record<string, string>>,
): string {
  return ['HEADER', 'BODY', 'FOOTER']
    .map(
      (type) =>
        template.components.find((item) => item.type?.toUpperCase() === type)
          ?.text,
    )
    .filter((text): text is string => Boolean(text))
    .map((text) =>
      text.replace(
        VARIABLE,
        (whole, name: string) => values[name]?.trim() || whole,
      ),
    )
    .join('\n\n');
}

/**
 * Sends a WhatsApp ticket's customer an approved template: the only way to reach them past the 24-hour window. Its
 * button stands in Reply's place in the reply box's row (`Composer`'s `replyInstead`), drawn as Reply, with `hint`, why
 * Reply is off, on hover or a tap.
 */
export function TemplateDialog({
  ticketId,
  onSent,
  hint,
}: {
  readonly ticketId: string;
  readonly onSent: (entries: readonly Entry[], saved: TicketDetail) => void;
  readonly hint?: string | null;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Hint
        text={hint}
        render={
          <Button
            type='button'
            variant='outline'
            className='relative min-w-0 shrink shadow-md shadow-foreground/5'
            onClick={() => setOpen(true)}
          />
        }
      >
        <ReplyIcon data-icon='inline-start' className='text-primary' />
        <span className='truncate'>{t('whatsapp.templates.send')}</span>
      </Hint>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('whatsapp.templates.dialogTitle')}</DialogTitle>
            <DialogDescription>
              {t('whatsapp.templates.dialogHint')}
            </DialogDescription>
          </DialogHeader>
          {open ? (
            <TemplateForm
              ticketId={ticketId}
              onCancel={() => setOpen(false)}
              onSent={(entries, saved) => {
                setOpen(false);
                onSent(entries, saved);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

interface TemplateInput {
  readonly type: 'reply';
  readonly whatsappTemplate: {
    readonly templateId: string;
    readonly values: Readonly<Record<string, string>>;
  };
}

function TemplateForm({
  ticketId,
  onCancel,
  onSent,
}: {
  readonly ticketId: string;
  readonly onCancel: () => void;
  readonly onSent: (entries: readonly Entry[], saved: TicketDetail) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { session } = useAuthentication();
  const outcome = usePendingOutcome<TemplateInput>(
    `${session?.user.id}:support:whatsapp-template:${ticketId}`,
  );
  const path = `tickets/${encodeURIComponent(ticketId)}`;
  const request = useListData<{ data: UsableTemplate[] }>(
    `${path}/imThread/templates`,
  );
  const templates = request.data?.data;
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [values, setValues] = useState<Readonly<Record<string, string>>>({});
  const [errors, setErrors] = useState<{
    template?: string;
    variables?: readonly string[];
    root?: string;
  }>({});
  const [busy, setBusy] = useState(false);
  const template = templates?.find(({ id }) => id === templateId);

  async function send(): Promise<void> {
    if (!template) {
      setErrors({ template: t('whatsapp.templates.chooseRequired') });
      return;
    }
    const missing = template.variables.filter((name) => !values[name]?.trim());
    if (missing.length) {
      setErrors({ variables: missing });
      return;
    }
    await submit({
      type: 'reply',
      whatsappTemplate: { templateId: template.id, values },
    });
  }

  async function submit(json: TemplateInput): Promise<void> {
    setErrors({});
    setBusy(true);
    try {
      const result = await outcome.run(json, (key, signal) =>
        api.request<{ data: { entries: Entry[]; ticket: TicketDetail } }>({
          path: `${path}/entries`,
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          json,
          signal,
        }),
      );
      if (!result) return;
      toaster.show({ type: 'success', title: t('whatsapp.templates.sent') });
      onSent(result.data.entries, result.data.ticket);
    } catch (failure: unknown) {
      setErrors({
        root:
          reasonOf(failure) === 'TEMPLATE_UNAVAILABLE'
            ? t('whatsapp.templates.refused')
            : t('supportEdit.saveFailed'),
      });
    } finally {
      setBusy(false);
    }
  }

  if (request.error)
    return <LoadError error={request.error} onRetry={request.reload} />;
  if (!templates) return <Spinner />;
  if (!templates.length)
    return (
      <>
        <p className='text-sm text-muted-foreground'>
          {t('whatsapp.templates.none')}
        </p>
        <DialogFooter>
          <Button type='button' variant='outline' onClick={onCancel}>
            {t('actions.cancel')}
          </Button>
        </DialogFooter>
      </>
    );
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) void send();
      }}
    >
      <FieldGroup>
        <UnknownOutcome
          outcome={outcome}
          onResend={(input) => void submit(input)}
          // The conversation behind the dialog shows what was sent; the person says whether it is there.
          check={() => Promise.resolve('unclear')}
          onReleased={(result) => {
            if (result === 'committed') onCancel();
          }}
        />
        <Field data-invalid={Boolean(errors.template)}>
          <FieldLabel>{t('whatsapp.templates.choose')}</FieldLabel>
          <Select
            value={templateId}
            items={Object.fromEntries(
              templates.map(({ id, name, language }) => [
                id,
                `${name} (${language})`,
              ]),
            )}
            onValueChange={(value) => {
              setTemplateId(value);
              setValues({});
              setErrors({});
            }}
          >
            <SelectTrigger aria-label={t('whatsapp.templates.choose')}>
              <SelectValue
                placeholder={t('whatsapp.templates.choosePlaceholder')}
              />
            </SelectTrigger>
            <SelectContent>
              {templates.map(({ id, name, language }) => (
                <SelectItem key={id} value={id}>
                  {`${name} (${language})`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError
            errors={[
              errors.template ? { message: errors.template } : undefined,
            ]}
          />
        </Field>
        {template?.variables.map((name) => {
          const invalid = errors.variables?.includes(name);
          return (
            <Field key={name} data-invalid={invalid}>
              <FieldLabel htmlFor={`template-variable-${name}`}>
                {`{{${name}}}`}
              </FieldLabel>
              <Input
                id={`template-variable-${name}`}
                maxLength={1024}
                value={values[name] ?? ''}
                aria-invalid={invalid ? true : undefined}
                onChange={(event) => {
                  setValues((current) => ({
                    ...current,
                    [name]: event.target.value,
                  }));
                  setErrors((current) => ({
                    ...current,
                    variables: current.variables?.filter(
                      (variable) => variable !== name,
                    ),
                  }));
                }}
              />
              <FieldError
                errors={[
                  invalid
                    ? { message: t('whatsapp.templates.valueRequired') }
                    : undefined,
                ]}
              />
            </Field>
          );
        })}
        {template ? (
          <Field>
            <FieldLabel>{t('whatsapp.templates.preview')}</FieldLabel>
            <p className='rounded-md border p-3 text-sm whitespace-pre-wrap'>
              {preview(template, values)}
            </p>
          </Field>
        ) : null}
        {errors.root && !outcome.unknown ? (
          <FieldError errors={[{ message: errors.root }]} />
        ) : null}
      </FieldGroup>
      <DialogFooter className='mt-4'>
        <Button
          type='button'
          variant='outline'
          disabled={busy}
          onClick={onCancel}
        >
          {t('actions.cancel')}
        </Button>
        <Button type='submit' disabled={busy}>
          {busy ? <Spinner data-icon='inline-start' /> : null}
          {t('whatsapp.templates.submit')}
        </Button>
      </DialogFooter>
    </form>
  );
}
