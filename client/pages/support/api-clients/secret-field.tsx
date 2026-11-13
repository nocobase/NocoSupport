import { copyText, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { CopyIcon, ExternalLinkIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';

/**
 * A secret on show the one time it can be read: selected on focus, with a button to copy it. For an address, `open` adds a
 * button that opens it in a new tab, labelled with its words.
 */
export function SecretField({
  value,
  label,
  open,
}: {
  readonly value: string;
  readonly label: string;
  readonly open?: string;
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
      {open ? (
        <Button
          variant='outline'
          nativeButton={false}
          render={<a href={value} target='_blank' rel='noreferrer' />}
        >
          <ExternalLinkIcon data-icon='inline-start' />
          {open}
        </Button>
      ) : null}
    </div>
  );
}
