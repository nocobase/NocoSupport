import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '#components/ui/button';

import type { MailAddress, MailEnvelope } from './types.js';

/** The Cc addresses shown before the rest fold behind a button. */
const CC_SHOWN = 3;

/** An address as a person: the name in the text's colour and the address quieter, or the address alone. */
function Person({ person }: { readonly person: MailAddress }): ReactElement {
  const name = person.name?.trim();
  return name && name !== person.address ? (
    <>
      <span className='text-foreground/80'>{name}</span> {person.address}
    </>
  ) : (
    <span className='text-foreground/80'>{person.address}</span>
  );
}

/**
 * Under a message that went by mail, labelled in a column of their own: a customer's, who it came from and whom it was
 * copied to, as the mail had them; a reply's, whom it was sent to and copied to, as it was sent. Every address keeps the
 * name the mail gave it, the sender's too: it can differ from the contact's name over the message. A long Cc list shows
 * its first few and folds the rest behind a count.
 */
export function MailEnvelopeLine({
  envelope,
}: {
  readonly envelope: MailEnvelope;
}): ReactElement | null {
  const { t } = useTranslation();
  const [allCc, setAllCc] = useState(false);
  if (!envelope.from && !envelope.to?.length && !envelope.cc.length)
    return null;
  const folded = allCc ? 0 : Math.max(0, envelope.cc.length - CC_SHOWN);
  const cc = folded ? envelope.cc.slice(0, CC_SHOWN) : envelope.cc;
  return (
    <dl className='grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-xs leading-5 text-muted-foreground'>
      {envelope.from ? (
        <>
          <dt>{t('mail.envelope.from')}</dt>
          <dd className='min-w-0 wrap-anywhere'>
            <Person person={envelope.from} />
          </dd>
        </>
      ) : null}
      {envelope.to?.length ? (
        <>
          <dt>{t('mail.envelope.to')}</dt>
          <dd className='flex min-w-0 flex-wrap gap-x-1'>
            {envelope.to.map((person, index, all) => (
              <span key={person.address} className='max-w-full wrap-anywhere'>
                <Person person={person} />
                {index < all.length - 1
                  ? t('mail.ccSeparator').trimEnd()
                  : null}
              </span>
            ))}
          </dd>
        </>
      ) : null}
      {envelope.cc.length ? (
        <>
          <dt>{t('mail.envelope.cc')}</dt>
          {/* Each person wraps whole, its comma kept with it rather than starting the next line; only an address
              longer than the line breaks inside. */}
          <dd className='flex min-w-0 flex-wrap gap-x-1'>
            {cc.map((person, index) => (
              <span key={person.address} className='max-w-full wrap-anywhere'>
                <Person person={person} />
                {index < cc.length - 1 || folded
                  ? t('mail.ccSeparator').trimEnd()
                  : null}
              </span>
            ))}
            {folded ? (
              <Button
                type='button'
                variant='link'
                // Words in the line, as the names before it: their size and height, no button frame or underline.
                className='h-auto rounded-sm border-0 p-0 text-xs leading-5 font-medium text-foreground/80 hover:text-primary hover:no-underline'
                onClick={() => setAllCc(true)}
              >
                {t('mail.envelope.ccMore', { count: folded })}
              </Button>
            ) : null}
          </dd>
        </>
      ) : null}
    </dl>
  );
}
