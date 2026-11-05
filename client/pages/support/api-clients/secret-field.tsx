import { copyText, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { CopyIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';

/** A secret on show the one time it can be read: selected on focus, with a button to copy it. */
export function SecretField({
  value,
  label,
}: {
  readonly value: string;
  readonly label: string;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  return (
    <div className='flex gap-2'>
      <Input
        readOnly
        value={value}
        aria-label={label}
        className='font-mono text-xs'
        onFocus={(event) => event.target.select()}
      />
      <Button
        type='button'
        variant='outline'
        onClick={() => {
          void copyText(value).then((success) => {
            toaster.show({
              type: success ? 'success' : 'error',
              title: t(
                success
                  ? 'apiClients.secret.copied'
                  : 'apiClients.secret.copyFailed',
              ),
            });
          });
        }}
      >
        <CopyIcon data-icon='inline-start' />
        {t('apiClients.secret.copy')}
      </Button>
    </div>
  );
}
