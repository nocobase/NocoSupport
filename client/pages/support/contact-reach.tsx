import { copyText } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { CheckIcon, CopyIcon, MailIcon, PhoneIcon } from 'lucide-react';
import { type ReactElement, useEffect, useState } from 'react';

import { Button } from '#components/ui/button';
import { cn } from 'cn';

import { useCopyToast } from './use-assignee-options.js';

/**
 * A contact's phone number or email, which a click copies: a copy mark after it on hover or focus, a check once copied,
 * and the toast a contact page's copy shows.
 * Its icon (`data-slot='reach-icon'`) names it where no column title does; a layout hides it with
 * `[&>[data-slot=reach-icon]]:hidden`.
 */
export function ContactReach({
  kind,
  value,
  className,
}: {
  readonly kind: 'phone' | 'email';
  readonly value: string;
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const toast = useCopyToast();
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  const Icon = kind === 'phone' ? PhoneIcon : MailIcon;
  const Mark = copied ? CheckIcon : CopyIcon;
  const label = copied
    ? t('support.copied')
    : t('contacts.directory.copy', {
        field: t(`contacts.fields.${kind}`),
      });
  return (
    <Button
      type='button'
      variant='link'
      aria-label={`${label} ${value}`}
      title={label}
      onClick={() =>
        void copyText(value).then((success) => {
          setCopied(success);
          toast(success);
        })
      }
      className={cn(
        // Button's text-sm unless the caller sizes it; the value and its marks carry their own colours below.
        'group/reach h-auto max-w-full min-w-0 shrink justify-start gap-1.5 rounded-sm border-0 p-0 text-left font-normal hover:no-underline',
        className,
      )}
    >
      <Icon
        aria-hidden
        data-slot='reach-icon'
        className='size-3.5 shrink-0 text-muted-foreground'
      />
      <span
        className={cn(
          'truncate text-foreground group-hover/reach:text-primary',
          kind === 'phone' && 'tabular-nums',
        )}
      >
        {value}
      </span>
      <Mark
        aria-hidden
        className={cn(
          'size-3.5 shrink-0 text-muted-foreground group-hover/reach:visible group-focus-visible/reach:visible',
          !copied && 'invisible',
        )}
      />
    </Button>
  );
}
