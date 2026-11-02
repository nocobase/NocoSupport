import { copyText } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { CheckIcon, CopyIcon, MailIcon, PhoneIcon } from 'lucide-react';
import { type ReactElement, useEffect, useState } from 'react';

import { cn } from 'cn';

/**
 * A contact's phone number or email: a link that calls or writes, and a copy button beside it on hover. The address
 * book shows its icon; a table column, whose header names it, leaves the icon out.
 */
export function ContactReach({
  kind,
  value,
  icon = true,
  className,
}: {
  readonly kind: 'phone' | 'email';
  readonly value: string;
  readonly icon?: boolean;
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  const Icon = kind === 'phone' ? PhoneIcon : MailIcon;
  const href =
    kind === 'phone'
      ? `tel:${value.replace(/[^\d+]/gu, '')}`
      : `mailto:${value}`;
  const copyLabel = copied
    ? t('support.copied')
    : t('contacts.directory.copy', {
        field: t(`contacts.fields.${kind}`),
      });
  return (
    <span
      className={cn(
        'group/reach inline-flex min-w-0 items-center gap-1.5',
        className,
      )}
    >
      {icon ? (
        <Icon aria-hidden className='size-3.5 shrink-0 text-muted-foreground' />
      ) : null}
      <a
        href={href}
        className={cn(
          'truncate text-foreground underline-offset-4 hover:underline',
          kind === 'phone' && 'tabular-nums',
        )}
        aria-label={`${t(`contacts.fields.${kind}`)} ${value}`}
      >
        {value}
      </a>
      <button
        type='button'
        aria-label={copyLabel}
        title={copyLabel}
        onClick={() => void copyText(value).then(setCopied)}
        className='invisible grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors group-focus-within/reach:visible group-hover/reach:visible hover:bg-hover hover:text-foreground'
      >
        {copied ? (
          <CheckIcon aria-hidden className='size-3.5' />
        ) : (
          <CopyIcon aria-hidden className='size-3.5' />
        )}
      </button>
    </span>
  );
}
