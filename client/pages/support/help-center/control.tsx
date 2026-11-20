import { copyText, useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { CopyIcon, ExternalLinkIcon, LifeBuoyIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';
import { useHref } from 'react-router';

import { Button } from '#components/ui/button';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '#components/ui/field';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '#components/ui/popover';
import { Switch } from '#components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import { statusOf } from '../errors.js';

interface Setting {
  readonly version: number;
  readonly values: { readonly enabled: boolean };
}

/**
 * The help center, the knowledge base page's action on its heading, as it opens the Public space's articles to anyone: whether it is open, at a
 * glance on the button, and in its popover the switch and the address to give customers. The setting is
 * `support.helpCenter`: `read` to see it here, `update` to turn it.
 */
export function HelpCenterControl(): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const read = useCan({
    resource: { type: 'settings', id: 'support.helpCenter' },
    action: 'read',
  });
  const update = useCan({
    resource: { type: 'settings', id: 'support.helpCenter' },
    action: 'update',
  });
  const href = useHref('/help');
  const address = `${window.location.origin}${href}`;
  const setting = useListData<{ data: Setting }>('supportSettings/helpCenter', {
    active: read.can,
  });
  const [error, setError] = useState<string>();
  const current = setting.data?.data;
  if (!read.can || !current) return null;
  const open = current.values.enabled;

  async function turn(enabled: boolean): Promise<void> {
    if (!current) return;
    setError(undefined);
    try {
      await api.request({
        path: 'supportSettings/helpCenter',
        method: 'PUT',
        json: { version: current.version, values: { enabled } },
      });
      toaster.show({ type: 'success', title: t('helpCenter.saved') });
    } catch (failure: unknown) {
      setError(
        statusOf(failure) === 409
          ? t('helpCenter.changed')
          : statusOf(failure) === 403
            ? t('support.saveError.forbidden')
            : t('supportEdit.saveFailed'),
      );
    } finally {
      setting.reload();
    }
  }

  return (
    <Popover>
      <PopoverTrigger
        render={<Button variant='outline' className='shrink-0' />}
      >
        <LifeBuoyIcon data-icon='inline-start' />
        {t('helpCenter.title')}
        {/* Open or not, said on the button so nobody has to open it to know: a dot in its colour, then the word. */}
        <span className='flex items-center gap-1.5 text-muted-foreground'>
          <span
            aria-hidden='true'
            className={cn(
              'size-1.5 rounded-full',
              open ? 'bg-(--status-success)' : 'bg-muted-foreground/50',
            )}
          />
          {open ? t('helpCenter.open') : t('helpCenter.closedShort')}
        </span>
      </PopoverTrigger>
      <PopoverContent
        align='end'
        className='w-[26rem] max-w-[calc(100vw-2rem)] gap-0 p-0'
      >
        <PopoverHeader className='p-4 pb-3'>
          <PopoverTitle>{t('helpCenter.title')}</PopoverTitle>
          <PopoverDescription>{t('helpCenter.description')}</PopoverDescription>
        </PopoverHeader>
        {/* The switch on its label's line, at the right, as a setting reads; what to check before opening it under. */}
        <Field
          orientation='horizontal'
          className='items-start justify-between gap-4 border-t px-4 py-3'
        >
          <FieldContent>
            <FieldLabel htmlFor='help-center-enabled'>
              {t('helpCenter.enabled')}
            </FieldLabel>
            <FieldDescription>{t('helpCenter.enabledHint')}</FieldDescription>
            {error ? <FieldError errors={[{ message: error }]} /> : null}
          </FieldContent>
          <Switch
            id='help-center-enabled'
            disabled={!update.can}
            checked={open}
            onCheckedChange={(checked) => void turn(checked)}
          />
        </Field>
        {/* The address whole, to read and give out, with copying and opening it as small actions beside it. */}
        <div className='flex flex-col gap-1.5 px-4 pt-1 pb-4'>
          <span className='text-sm font-medium'>{t('helpCenter.address')}</span>
          <div className='flex items-center gap-1 rounded-md bg-muted/60 py-1 pr-1 pl-2.5'>
            <span
              className='min-w-0 flex-1 truncate font-mono text-xs'
              title={address}
            >
              {address}
            </span>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant='ghost'
                    size='icon-sm'
                    aria-label={t('apiClients.secret.copy')}
                    onClick={() => {
                      void copyText(address).then((success) => {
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
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant='ghost'
                    size='icon-sm'
                    nativeButton={false}
                    aria-label={t('helpCenter.openLink')}
                    render={
                      <a href={address} target='_blank' rel='noreferrer' />
                    }
                  />
                }
              >
                <ExternalLinkIcon />
              </TooltipTrigger>
              <TooltipContent>{t('helpCenter.openLink')}</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
