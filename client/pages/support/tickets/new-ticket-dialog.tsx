import { RouteDialog } from '#components/route-dialog';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';
export function NewTicketDialog({
  portal = false,
  formId,
  children,
}: {
  portal?: boolean;
  formId: string;
  children: (setSubmitting: (value: boolean) => void) => ReactElement;
}): ReactElement {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  return (
    // The default width: the form now holds a list of files (I1; attachments design §3.4). Full width on a phone.
    // Leaving with anything entered asks first, by every way out: the dialog's own question, from the form's values.
    <RouteDialog
      title={portal ? t('portal.new.title') : t('tickets.create.title')}
      footer={
        <Footer portal={portal} formId={formId} submitting={submitting} />
      }
    >
      {children(setSubmitting)}
    </RouteDialog>
  );
}

function Footer({
  portal,
  formId,
  submitting,
}: {
  portal: boolean;
  formId: string;
  readonly submitting: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const { close } = useRouteOverlay();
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
        form={formId}
        disabled={submitting}
        focusableWhenDisabled={portal}
      >
        {submitting ? <Spinner data-icon='inline-start' /> : null}
        {portal
          ? submitting
            ? t('portal.new.creating')
            : t('portal.new.create')
          : submitting
            ? t('actions.saving')
            : t('actions.create')}
      </Button>
    </>
  );
}
