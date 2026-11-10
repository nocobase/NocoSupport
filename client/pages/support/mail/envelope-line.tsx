import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { MailAddress, MailEnvelope } from './types.js';

const labelOf = (item: MailAddress): string =>
  item.name && item.name !== item.address
    ? `${item.name} <${item.address}>`
    : item.address;

/**
 * Under a customer message that came by mail: the address it came from and whom it was copied to, as the mail had
 * them; the message's name says only which contact it is.
 */
export function MailEnvelopeLine({
  envelope,
}: {
  readonly envelope: MailEnvelope;
}): ReactElement | null {
  const { t } = useTranslation();
  if (!envelope.from && !envelope.cc.length) return null;
  return (
    <p className='flex min-w-0 flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground'>
      {envelope.from ? (
        <span className='min-w-0 break-all'>
          {t('mail.envelope.from', { address: envelope.from.address })}
        </span>
      ) : null}
      {envelope.cc.length ? (
        <span className='min-w-0 break-words'>
          {t('mail.envelope.cc', {
            addresses: envelope.cc.map(labelOf).join(', '),
          })}
        </span>
      ) : null}
    </p>
  );
}
