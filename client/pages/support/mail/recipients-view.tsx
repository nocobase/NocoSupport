import { useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { PencilIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';

import { PropertyMultiSelect } from '#components/property-fields';
import { Button } from '#components/ui/button';

import { usePropertyLabels } from '../use-property-labels.js';
import {
  isMailAddress,
  recipientValue,
  useMailRecipients,
  type MailRecipient,
  type MailRecipientsState,
} from './recipients.js';
import { Hint } from '#components/hint';

/** A recipient as the mail names them: the name, then the address quieter, or the address alone. */
export function RecipientName({
  recipient,
  note,
  truncate = false,
}: {
  readonly recipient: MailRecipient;
  /** Said after them, quieter, such as where an address was found. */
  readonly note?: string;
  /** One line, cut short with the whole in its tooltip, as an option or a chip; otherwise it wraps. */
  readonly truncate?: boolean;
}): ReactElement {
  const name = recipient.name.trim();
  return (
    <Hint
      text={truncate ? recipient.address : undefined}
      render={
        <span
          className={
            truncate ? 'block min-w-0 truncate' : 'min-w-0 wrap-anywhere'
          }
        />
      }
    >
      {name && name !== recipient.address ? (
        <>
          {name}{' '}
          <span className='text-muted-foreground'>{recipient.address}</span>
        </>
      ) : (
        recipient.address
      )}
      {note ? <span className='text-muted-foreground'> · {note}</span> : null}
    </Hint>
  );
}

/**
 * The Cc as chips over whom it may copy: those copied now, the company's other contacts, then the addresses its mail
 * was copied to; any other address is typed. Inline in a card, it reads as names until edited.
 */
export function MailCcSelect({
  id,
  state,
  plain = true,
}: {
  readonly id: string;
  readonly state: MailRecipientsState;
  /** In a card the chosen read as names; elsewhere as chips. */
  readonly plain?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const labels = usePropertyLabels();
  const toaster = useToaster();
  const { data } = state;
  const options = [...data.cc, ...data.options].map((recipient) => ({
    value: recipientValue(recipient),
    label: `${recipient.name} ${recipient.address}`,
    render: <RecipientName recipient={recipient} truncate />,
  }));
  return (
    <PropertyMultiSelect
      id={id}
      aria-label={t('mail.recipients.cc')}
      labels={{
        ...labels,
        noOptions: t('mail.recipients.noOptions'),
        createNamed: t('mail.recipients.addAddress'),
      }}
      options={options}
      plain={plain}
      placeholder={t('mail.recipients.none')}
      value={data.cc.map(recipientValue)}
      disabled={!state.canEdit || state.saving}
      // A typed address is copied as it is; anything else is refused here, before the server would.
      onCreate={(typed) => {
        if (isMailAddress(typed))
          return Promise.resolve(typed.trim().toLowerCase());
        toaster.show({
          type: 'error',
          title: t('mail.recipients.invalidAddress'),
        });
        return Promise.resolve(undefined);
      }}
      onChange={(value) => void state.saveCc(value)}
    />
  );
}

/**
 * Above the reply box when the reply goes by mail: whom it goes to and whom it is copied to. The pencil turns the Cc
 * into its field in place, for this reply and every later one, until Done.
 */
export function ReplyRecipients(): ReactElement | null {
  const { t } = useTranslation();
  const state = useMailRecipients();
  const [editing, setEditing] = useState(false);
  if (!state?.data.to) return null;
  const { to, cc } = state.data;
  // Nobody copied: no Cc row, only a way to add one after whom it goes to.
  const folded = !editing && cc.length === 0;
  return (
    <dl className='grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2 gap-y-0.5 text-xs leading-5 text-muted-foreground'>
      <dt>{t('mail.recipients.to')}</dt>
      <dd className='flex min-w-0 flex-wrap items-baseline gap-x-2 text-foreground/80'>
        <RecipientName recipient={to} />
        {folded && state.canEdit ? (
          <Button
            variant='link'
            size='sm'
            // Under the pointer it changes colour, as a link in the side column does, without an underline.
            className='h-auto p-0 text-xs text-muted-foreground no-underline hover:text-primary hover:no-underline'
            onClick={() => setEditing(true)}
          >
            {t('mail.recipients.addCc')}
          </Button>
        ) : null}
      </dd>
      {folded ? null : (
        <CcRow
          editing={editing && state.canEdit}
          onEdit={() => setEditing(true)}
          onDone={() => setEditing(false)}
        />
      )}
    </dl>
  );
}

/** The Cc row: whom the reply is copied to, or its field while it is changed. */
function CcRow({
  editing,
  onEdit,
  onDone,
}: {
  readonly editing: boolean;
  readonly onEdit: () => void;
  readonly onDone: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const state = useMailRecipients();
  if (!state) return null;
  const { cc } = state.data;
  return (
    <>
      <dt className={editing ? 'self-start pt-1' : undefined}>
        {t('mail.recipients.cc')}
      </dt>
      {editing ? (
        // No hint: the reply box shows whom it copies every time it opens.
        <dd className='flex min-w-0 items-start gap-2 text-sm'>
          <div className='min-w-0 flex-1'>
            <MailCcSelect id='reply-cc' state={state} plain={false} />
          </div>
          <Button variant='ghost' size='sm' className='h-7' onClick={onDone}>
            {t('mail.recipients.done')}
          </Button>
        </dd>
      ) : (
        <dd className='flex min-w-0 flex-wrap items-baseline gap-x-1'>
          {cc.length ? (
            cc.map((recipient, index) => (
              <span
                key={recipientValue(recipient)}
                className='max-w-full text-foreground/80 wrap-anywhere'
              >
                <RecipientName recipient={recipient} />
                {index < cc.length - 1 ? t('mail.ccSeparator').trimEnd() : null}
              </span>
            ))
          ) : (
            <span>{t('mail.recipients.none')}</span>
          )}
          {state.canEdit ? (
            <Button
              variant='ghost'
              size='icon-xs'
              className='size-5 self-center text-muted-foreground'
              aria-label={t('mail.recipients.edit')}
              title={t('mail.recipients.edit')}
              onClick={onEdit}
            >
              <PencilIcon className='size-3' />
            </Button>
          ) : null}
        </dd>
      )}
    </>
  );
}
