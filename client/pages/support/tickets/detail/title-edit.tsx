import { useTranslation } from '@nocobase/i18n/client';
import { MoreHorizontalIcon, PencilIcon } from 'lucide-react';
import type { ReactElement, ReactNode, Ref } from 'react';

import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';

import { InlineTitlePencil, InlineTitleText } from '../../inline-title.js';
import { useInlineSave } from '../../use-inline-save.js';
import type { TicketDetail } from '../types.js';

/**
 * A ticket's title in its page's heading, edited in place as a task's is, through the pencil after it. Every
 * ticket's title may be changed, whoever wrote it: it is the team's name for the ticket.
 */
export function TicketTitleText({
  ticket,
  editing,
  onEditingChange,
  onSaved,
  onNotFound,
  ref,
}: {
  readonly ticket: TicketDetail;
  readonly editing: boolean;
  readonly onEditingChange: (editing: boolean) => void;
  readonly onSaved: (ticket: TicketDetail) => void;
  readonly onNotFound: () => void;
  readonly ref?: Ref<HTMLSpanElement>;
}): ReactElement {
  const { t } = useTranslation();
  const { saving, errors, save, clearError } = useInlineSave<TicketDetail>({
    path: `tickets/${encodeURIComponent(ticket.id)}`,
    record: ticket,
    onSaved,
    onNotFound,
    fieldMessage: () => t('tickets.form.titleRequired'),
  });
  return (
    <InlineTitleText
      ref={ref}
      title={ticket.title}
      label={t('tickets.fields.title')}
      requiredMessage={t('tickets.form.titleRequired')}
      editing={editing}
      onEditingChange={onEditingChange}
      save={(title) => save('title', title)}
      saving={saving === 'title'}
      error={errors.title}
      clearError={() => clearError('title')}
    />
  );
}

/** The pencil after the title, shown while the pointer is over the header. */
export function TicketTitlePencil({
  onEdit,
  inline,
}: {
  readonly onEdit: () => void;
  /** In the line beside the title's translate control (`InlineTitlePencil`). */
  readonly inline?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <InlineTitlePencil
      label={t('tickets.detail.editTitle')}
      onEdit={onEdit}
      inline={inline}
    />
  );
}

/** On a phone, the title's ways to translate and edit it in one More menu after it, as a message's are. */
export function TicketTitleMenu({
  translate,
  onEdit,
}: {
  /** The title's translate control, as a submenu (`TranslateIn`); none while it cannot be translated. */
  readonly translate?: ReactNode;
  readonly onEdit?: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type='button'
            variant='ghost'
            size='icon-sm'
            aria-label={t('tickets.detail.titleMore')}
            className='text-muted-foreground'
          />
        }
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-auto min-w-36'>
        <DropdownMenuGroup>
          {translate}
          {onEdit ? (
            <DropdownMenuItem onClick={onEdit}>
              <PencilIcon />
              {t('tickets.detail.editTitle')}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
