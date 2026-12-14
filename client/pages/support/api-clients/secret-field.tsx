import { copyText, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { CopyIcon, ExternalLinkIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';

/**
 * A value to read and hand on, never typed: an address to give out, a webhook's URL, a secret on show the one time it
 * can be read. One quiet box holds it whole in monospace, selected on focus, with copying it as a small action at its
 * end. For an address, `open` adds opening it in a new tab, named by its words. The same wherever the site shows one
 * (the connections' settings, API access, the web form, the help center).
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
    <div
      data-slot='secret-field'
      className='flex min-w-0 items-center gap-1 rounded-md bg-muted/60 py-1 pr-1 pl-2.5 focus-within:ring-2 focus-within:ring-ring/20 dark:bg-input/30'
    >
      {/* The input with no box of its own: the field's is around it and its actions. On a dark ground the box takes the
          form controls' own tint, so it reads as one of them. */}
      <Input
        readOnly
        value={value}
        aria-label={label}
        title={value}
        className='h-6 flex-1 truncate rounded-none border-0 bg-transparent p-0 font-mono text-xs focus-visible:ring-0 md:text-xs dark:bg-transparent'
        onFocus={(event) => event.target.select()}
      />
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
              aria-label={t('apiClients.secret.copy')}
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
            />
          }
        >
          <CopyIcon />
        </TooltipTrigger>
        <TooltipContent>{t('apiClients.secret.copy')}</TooltipContent>
      </Tooltip>
      {open ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant='ghost'
                size='icon-sm'
                nativeButton={false}
                aria-label={open}
                render={<a href={value} target='_blank' rel='noreferrer' />}
              />
            }
          >
            <ExternalLinkIcon />
          </TooltipTrigger>
          <TooltipContent>{open}</TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}
